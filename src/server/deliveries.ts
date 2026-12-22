import { and, asc, desc, eq, gte, inArray, isNull, notInArray, or, sql } from 'drizzle-orm'
import type { Db, Tx } from '../db/client'
import { deliveryRegions, orderHistory, orderItems, orders, users, type OrderLocation } from '../db/schema'
import { can } from '../domain/access'
import { DomainError } from '../domain/errors'
import { forwardPath } from '../domain/order'
import { bestRoute, promisedMinutes, type Point } from '../domain/route'
import { slugify } from '../domain/slug'
import { mapServices, type MapServices } from './routing'

/** O que o entregador vê: entregas livres e as dele. As de outro entregador ficam de fora. */
export async function getDeliveries(db: Db, storeId: string, courierId: string) {
  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.storeId, storeId),
        eq(orders.fulfillmentType, 'DELIVERY'),
        inArray(orders.status, ['READY', 'OUT_FOR_DELIVERY']),
        or(isNull(orders.courierId), eq(orders.courierId, courierId))
      )
    )
    // Quem já está na rota vem na ordem dela; o que entrou depois fica no fim.
    .orderBy(sql`${orders.routePosition} asc nulls last`, asc(orders.createdAt))
  const items = rows.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.id)))
    : []
  return rows.map((order) => ({
    ...order,
    mine: order.courierId === courierId && order.status === 'OUT_FOR_DELIVERY',
    items: items.filter((item) => item.orderId === order.id),
  }))
}

async function changeDelivery(
  db: Db,
  storeId: string,
  courierId: string,
  orderId: string,
  to: 'OUT_FOR_DELIVERY' | 'DELIVERED'
) {
  await db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId), eq(orders.fulfillmentType, 'DELIVERY')))
      .for('update')
    if (!order) throw new DomainError('PEDIDO_NAO_ENCONTRADO', 'Pedido não encontrado.')
    if (order.courierId && order.courierId !== courierId) {
      throw new DomainError('ENTREGA', 'Outro entregador já está com este pedido.')
    }
    if (order.status === to && order.courierId === courierId) return
    const allowed =
      to === 'OUT_FOR_DELIVERY'
        ? order.status === 'READY' || order.status === 'OUT_FOR_DELIVERY'
        : order.status === 'OUT_FOR_DELIVERY' && order.courierId === courierId
    if (!allowed) throw new DomainError('ENTREGA', 'Este pedido mudou de etapa. Atualize a tela.')
    if (order.status !== to) {
      await tx.insert(orderHistory).values({ storeId, orderId, from: order.status, to })
    }
    await tx
      .update(orders)
      // Quem acabou de sair ainda não está na rota de ninguém.
      .set({ status: to, courierId, ...(order.status !== to && to === 'OUT_FOR_DELIVERY' && { routePosition: null, routeEta: null }) })
      .where(eq(orders.id, orderId))
  })
}

export const claimDelivery = (db: Db, storeId: string, courierId: string, orderId: string) =>
  changeDelivery(db, storeId, courierId, orderId, 'OUT_FOR_DELIVERY')
export const finishDelivery = (db: Db, storeId: string, courierId: string, orderId: string) =>
  changeDelivery(db, storeId, courierId, orderId, 'DELIVERED')

/** Entregas que esta pessoa concluiu hoje, no calendário da loja. */
export async function getDeliveredToday(db: Db, store: { id: string; timeZone: string }, courierId: string) {
  const today = sql<Date>`date_trunc('day', now() at time zone ${store.timeZone}) at time zone ${store.timeZone}`
  const rows = await db
    .select({ order: orders, deliveredAt: orderHistory.at })
    .from(orders)
    .innerJoin(orderHistory, and(eq(orderHistory.orderId, orders.id), eq(orderHistory.to, 'DELIVERED')))
    .where(and(eq(orders.storeId, store.id), eq(orders.courierId, courierId), eq(orders.status, 'DELIVERED'), eq(orders.fulfillmentType, 'DELIVERY'), gte(orderHistory.at, today)))
    .orderBy(desc(orderHistory.at))
  return rows.map(({ order, deliveredAt }) => ({ ...order, deliveredAt }))
}

/** Sai com vários pedidos. Se algum já foi com outra pessoa, os demais seguem. */
export async function claimDeliveries(db: Db, storeId: string, courierId: string, ids: string[]) {
  const failed: string[] = []
  for (const id of new Set(ids)) {
    try {
      await claimDelivery(db, storeId, courierId, id)
    } catch (error) {
      if (!(error instanceof DomainError)) throw error
      failed.push(error.message)
    }
  }
  return { taken: new Set(ids).size - failed.length, failed }
}

const MAX_STOPS = 25

/** Põe as entregas da pessoa na melhor ordem, pesando tempo de rua e prazo prometido, e grava a rota. */
export async function planCourierRoute(
  db: Db,
  store: { id: string; prepTime: string | null },
  courierId: string,
  origin: Point | null,
  services: MapServices = mapServices,
  now = new Date()
) {
  const mine = and(eq(orders.storeId, store.id), eq(orders.courierId, courierId), eq(orders.status, 'OUT_FOR_DELIVERY'), eq(orders.fulfillmentType, 'DELIVERY'))
  const rows = await db.select().from(orders).where(mine).orderBy(asc(orders.createdAt)).limit(MAX_STOPS)
  if (rows.length === 0) throw new DomainError('ROTA', 'Você não está com nenhuma entrega.')
  const regions = await db.select().from(deliveryRegions).where(eq(deliveryRegions.storeId, store.id))

  const located: { order: (typeof rows)[number]; location: OrderLocation }[] = []
  for (const order of rows) {
    if (!order.address) continue
    let location = order.location
    if (!location) {
      location = await services.locate(order.address).catch(() => null)
      if (location) await db.update(orders).set({ location }).where(eq(orders.id, order.id))
    }
    if (!location) {
      const { district } = order.address
      const region = regions.find((r) => r.latitude !== null && r.longitude !== null && slugify(r.name) === slugify(district))
      if (region) location = { latitude: region.latitude!, longitude: region.longitude!, exact: false }
    }
    if (location) located.push({ order, location })
  }
  if (located.length === 0) throw new DomainError('ROTA', 'O mapa não achou os endereços agora. Tente de novo em instantes.')

  const points: Point[] = [...(origin ? [origin] : []), ...located.map((l) => l.location)]
  const { seconds, metres, estimated } = await services.matrix(points)
  const promised = promisedMinutes(store.prepTime)
  const { order: sequence, arrivals } = bestRoute({
    seconds,
    hasOrigin: origin !== null,
    deadlines: located.map(({ order }) => (promised === null ? null : promised * 60 - (now.getTime() - order.createdAt.getTime()) / 1000)),
  })
  const route = sequence.map((index, position) => ({ ...located[index], eta: new Date(now.getTime() + arrivals[position] * 1000) }))
  // Endereço que o mapa não conhece fica por último, sem previsão.
  const missing = rows.filter((row) => !located.some((l) => l.order.id === row.id))
  await db.transaction(async (tx) => {
    for (const [index, stop] of [...route, ...missing.map((order) => ({ order, eta: null }))].entries()) {
      await tx.update(orders).set({ routePosition: index + 1, routeEta: stop.eta }).where(and(mine, eq(orders.id, stop.order.id)))
    }
  })
  const path = [...(origin ? [0] : []), ...sequence.map((index) => index + (origin ? 1 : 0))]
  return {
    ids: [...route.map((r) => r.order.id), ...missing.map((o) => o.id)],
    missing: missing.map((o) => o.number),
    metres: path.slice(1).reduce((sum, to, index) => sum + metres[path[index]][to], 0),
    line: await services.line(path.map((index) => points[index])),
    estimated,
  }
}

export async function getCourierBoard(db: Db, store: { id: string; timeZone: string }, courierId: string) {
  const [open, delivered] = await Promise.all([getDeliveries(db, store.id, courierId), getDeliveredToday(db, store, courierId)])
  return { open, delivered, readAt: Date.now() }
}

/** Números das entregas que a pessoa já tem na rua. */
export async function ordersOnRoad(db: Db | Tx, storeId: string, courierId: string, except: string[] = []) {
  const rows = await db
    .select({ number: orders.number })
    .from(orders)
    .where(and(eq(orders.storeId, storeId), eq(orders.courierId, courierId), eq(orders.status, 'OUT_FOR_DELIVERY'), except.length > 0 ? notInArray(orders.id, except) : undefined))
    .orderBy(asc(orders.number))
  return rows.map((r) => r.number)
}

/**
 * A loja escolhe quem leva: o pedido vai para "A caminho" já no nome da pessoa.
 * Se ela estiver na rua e `confirmed` for falso, nada muda e voltam os números que ela já leva.
 */
export async function assignCourier(db: Db, storeId: string, orderId: string, courierId: string, confirmed: boolean): Promise<number[] | null> {
  return db.transaction(async (tx) => {
    // Trava a pessoa: duas escolhas ao mesmo tempo não escapam da confirmação.
    const [courier] = await tx.select().from(users).where(and(eq(users.id, courierId), eq(users.storeId, storeId))).for('no key update')
    if (!courier?.active || !can(courier, 'deliveries')) throw new DomainError('ENTREGA', 'Essa pessoa não tem acesso a Entregas.')
    const [order] = await tx.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.storeId, storeId))).for('update')
    if (!order) throw new DomainError('PEDIDO_NAO_ENCONTRADO', 'Pedido não encontrado.')
    if (order.fulfillmentType !== 'DELIVERY') throw new DomainError('ENTREGA', 'Este pedido é para retirar na loja.')
    if (order.status === 'OUT_FOR_DELIVERY' && order.courierId === courierId) return null
    const path = order.status === 'OUT_FOR_DELIVERY' ? [] : forwardPath(order.status, 'OUT_FOR_DELIVERY', 'DELIVERY')
    if (!path) throw new DomainError('ENTREGA', 'Este pedido mudou de etapa. Atualize a tela.')
    const busy = await ordersOnRoad(tx, storeId, courierId, [orderId])
    if (busy.length > 0 && !confirmed) return busy
    if (path.length > 0) {
      await tx.insert(orderHistory).values(path.map((to, index) => ({ storeId, orderId, from: path[index - 1] ?? order.status, to })))
    }
    await tx.update(orders).set({ status: 'OUT_FOR_DELIVERY', courierId, routePosition: null, routeEta: null }).where(eq(orders.id, orderId))
    return null
  })
}
