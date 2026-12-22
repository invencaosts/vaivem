import { randomBytes } from 'node:crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'
import type { Db, Tx } from '../db/client'
import {
  businessHours,
  deliveryRegions,
  orderHistory,
  orderItems,
  orders,
  products,
  stores,
} from '../db/schema'
import { checkoutSchema, type CheckoutInput } from '../domain/checkout'
import { resolveDeliveryFee } from '../domain/delivery'
import { DomainError } from '../domain/errors'
import { canTransitionOrder, forwardPath, type OrderStatus } from '../domain/order'
import { bestPromotionalPrice } from '../domain/promotions'
import { computeEffectivePrice } from '../domain/pricing'
import { resolveOptions } from '../domain/options'
import { getOptionsByProduct } from './options'
import { getActivePromotions } from './promotions'
import { sumCents } from '../domain/money'
import { computeStoreOpenState } from '../domain/store-hours'

export type Order = typeof orders.$inferSelect

/**
 * Cria o pedido. Preço, desconto e taxa são sempre recalculados aqui.
 * Idempotente por `idempotencyKey`, inclusive com chamadas simultâneas.
 */
export async function createOrder(
  db: Db,
  storeId: string,
  raw: CheckoutInput,
  customerId: string | null = null,
  now = new Date()
): Promise<Order> {
  const input = checkoutSchema.parse(raw)

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`checkout:${storeId}:${input.idempotencyKey}`}, 0))`
    )
    const [existing] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.storeId, storeId), eq(orders.idempotencyKey, input.idempotencyKey)))
    if (existing) return existing

    const [shop] = await tx
      .select()
      .from(stores)
      .where(and(eq(stores.id, storeId), eq(stores.active, true)))
    if (!shop) throw new DomainError('LOJA_NAO_ENCONTRADA', 'Loja não encontrada.')
    const hours = await tx.select().from(businessHours).where(eq(businessHours.storeId, storeId))
    if (!shop.acceptingOrders || !computeStoreOpenState(hours, shop.timeZone, now).open) {
      throw new DomainError('LOJA_FECHADA', 'A loja não está recebendo pedidos agora.')
    }
    if (!shop.fulfillmentTypes.includes(input.fulfillmentType)) {
      throw new DomainError('ENTREGA_INDISPONIVEL', 'Essa forma de entrega não está disponível.')
    }
    if (!shop.paymentMethods.includes(input.paymentMethod)) {
      throw new DomainError('PAGAMENTO_INDISPONIVEL', 'Essa forma de pagamento não está disponível.')
    }

    const catalog = await lockProducts(tx, storeId, input.items)
    const rules = await getActivePromotions(tx, storeId, now)
    const optionsOf = await getOptionsByProduct(tx, storeId)

    const lines = input.items.map((item) => {
      const product = catalog.get(item.productId)!
      const price = computeEffectivePrice(product.priceCents, bestPromotionalPrice(rules, product))
      // Promoção vale no produto; adicional é sempre cobrado inteiro.
      const { chosen, extraCents } = resolveOptions(optionsOf.get(product.id) ?? [], item.optionIds)
      const unitPriceCents = price.effectivePriceCents + extraCents
      return {
        productId: product.id,
        productName: product.name,
        quantity: item.quantity,
        notes: item.notes,
        stockTaken: product.stock !== null,
        options: chosen,
        unitPriceCents,
        totalCents: unitPriceCents * item.quantity,
        discountCents: price.discountCents * item.quantity,
      }
    })

    const merchandiseCents = sumCents(lines.map((l) => l.totalCents))
    const discountCents = sumCents(lines.map((l) => l.discountCents))
    if (merchandiseCents < shop.minimumOrderCents) {
      throw new DomainError('ABAIXO_DO_MINIMO', 'O pedido está abaixo do valor mínimo da loja.')
    }

    const address = input.fulfillmentType === 'DELIVERY' ? input.address : null
    const delivery = address
      ? resolveDeliveryFee({
          address,
          regions: await tx
            .select()
            .from(deliveryRegions)
            .where(and(eq(deliveryRegions.storeId, storeId), eq(deliveryRegions.active, true))),
          fixedFeeCents: shop.deliveryFeeCents,
          freeFromCents: shop.freeDeliveryFromCents,
          merchandiseCents,
        })
      : { feeCents: 0, region: null }
    const totalCents = merchandiseCents + delivery.feeCents
    if (input.expectedTotalCents !== null && input.expectedTotalCents !== totalCents) {
      throw new DomainError('TOTAL_MUDOU', 'Os valores mudaram. Confira o novo total e envie de novo.')
    }
    if (input.changeForCents !== null && input.changeForCents < totalCents) {
      throw new DomainError('TROCO_INVALIDO', 'O troco precisa ser para um valor igual ou maior que o total.')
    }

    const [{ number }] = await tx
      .update(stores)
      .set({ lastOrderNumber: sql`${stores.lastOrderNumber} + 1` })
      .where(eq(stores.id, storeId))
      .returning({ number: stores.lastOrderNumber })
    const [order] = await tx
      .insert(orders)
      .values({
        storeId,
        number,
        trackingCode: randomBytes(12).toString('base64url'),
        idempotencyKey: input.idempotencyKey,
        paymentMethod: input.paymentMethod,
        fulfillmentType: input.fulfillmentType,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerId,
        address,
        regionName: delivery.region?.name ?? null,
        notes: input.notes,
        subtotalCents: merchandiseCents + discountCents,
        discountCents,
        deliveryFeeCents: delivery.feeCents,
        totalCents,
        changeForCents: input.changeForCents,
      })
      .returning()

    await tx.insert(orderItems).values(
      lines.map((line) => ({
        storeId,
        orderId: order.id,
        productId: line.productId,
        productName: line.productName,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        options: line.options,
        totalCents: line.totalCents,
        stockTaken: line.stockTaken,
        notes: line.notes,
      }))
    )
    for (const line of lines.filter((l) => l.stockTaken)) {
      await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${line.quantity}` })
        .where(eq(products.id, line.productId))
    }
    await tx.insert(orderHistory).values({ storeId, orderId: order.id, to: 'PENDING' })
    return order
  })
}

/** Move o pedido de etapa. Recusar ou cancelar devolve o estoque que ele tinha baixado. */
export async function transitionOrder(
  db: Db,
  storeId: string,
  orderId: string,
  to: OrderStatus,
  reason: string | null = null
): Promise<Order> {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
      .for('update')
    if (!order) throw new DomainError('PEDIDO_NAO_ENCONTRADO', 'Pedido não encontrado.')
    if (order.status === to) return order
    if (!canTransitionOrder(order.status, to, order.fulfillmentType)) {
      throw new DomainError('TRANSICAO_INVALIDA', 'O pedido não pode ir para essa etapa.')
    }

    if (to === 'CANCELLED' || to === 'REJECTED') {
      const items = await tx
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.orderId, order.id), eq(orderItems.stockTaken, true)))
        // Mesma ordem de bloqueio do checkout, para não haver deadlock.
        .orderBy(orderItems.productId)
      for (const item of items) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${item.quantity}` })
          .where(eq(products.id, item.productId))
      }
    }
    await tx.insert(orderHistory).values({ storeId, orderId: order.id, from: order.status, to, reason })
    const [updated] = await tx
      .update(orders)
      .set({ status: to })
      .where(eq(orders.id, order.id))
      .returning()
    return updated
  })
}

/** Avança várias etapas de uma vez, registrando cada uma. Ou todas valem, ou nenhuma. */
export async function advanceOrder(db: Db, storeId: string, orderId: string, to: OrderStatus): Promise<Order> {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
      .for('update')
    if (!order) throw new DomainError('PEDIDO_NAO_ENCONTRADO', 'Pedido não encontrado.')
    if (order.status === to) return order
    const path = forwardPath(order.status, to, order.fulfillmentType)
    if (!path) throw new DomainError('TRANSICAO_INVALIDA', 'O pedido não pode ir para essa etapa.')
    await tx.insert(orderHistory).values(
      path.map((step, index) => ({ storeId, orderId, from: path[index - 1] ?? order.status, to: step }))
    )
    const [updated] = await tx.update(orders).set({ status: to }).where(eq(orders.id, orderId)).returning()
    return updated
  })
}

/** Bloqueia os produtos em ordem fixa e confere disponibilidade somando linhas repetidas. */
async function lockProducts(
  tx: Tx,
  storeId: string,
  items: { productId: string; quantity: number }[]
) {
  const wanted = new Map<string, number>()
  for (const item of items) {
    wanted.set(item.productId, (wanted.get(item.productId) ?? 0) + item.quantity)
  }
  const rows = await tx
    .select()
    .from(products)
    .where(
      and(
        eq(products.storeId, storeId),
        inArray(products.id, [...wanted.keys()]),
        eq(products.active, true)
      )
    )
    .orderBy(products.id)
    .for('update')
  if (rows.length !== wanted.size) {
    throw new DomainError('PRODUTO_INDISPONIVEL', 'Um item da sacola saiu do cardápio.')
  }
  for (const row of rows) {
    if (row.stock !== null && row.stock < wanted.get(row.id)!) {
      throw new DomainError('SEM_ESTOQUE', `${row.name}: restam só ${row.stock}.`)
    }
  }
  return new Map(rows.map((row) => [row.id, row]))
}
