import { and, desc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm'
import type { Db, Tx } from '../db/client'
import { categories, products, promotions, promotionTargets } from '../db/schema'
import { DomainError } from '../domain/errors'
import type { PromotionKind, PromotionRule, PromotionScope } from '../domain/promotions'

async function withTargets<T extends { id: string }>(db: Db | Tx, rows: T[]) {
  const targets = rows.length
    ? await db.select().from(promotionTargets).where(inArray(promotionTargets.promotionId, rows.map((r) => r.id)))
    : []
  return rows.map((row) => {
    const mine = targets.filter((t) => t.promotionId === row.id)
    return {
      ...row,
      productIds: mine.flatMap((t) => t.productId ?? []),
      categoryIds: mine.flatMap((t) => t.categoryId ?? []),
    }
  })
}

/** Promoções valendo agora. Vitrine, painel e fechamento do pedido usam esta mesma leitura. */
export async function getActivePromotions(db: Db | Tx, storeId: string, now = new Date()): Promise<PromotionRule[]> {
  const rows = await db
    .select()
    .from(promotions)
    .where(
      and(
        eq(promotions.storeId, storeId),
        eq(promotions.active, true),
        lte(promotions.startsAt, now),
        or(isNull(promotions.endsAt), gt(promotions.endsAt, now))
      )
    )
  return withTargets(db, rows)
}

export async function listPromotions(db: Db, storeId: string) {
  return withTargets(db, await db.select().from(promotions).where(eq(promotions.storeId, storeId)).orderBy(desc(promotions.createdAt)))
}

export interface PromotionInput {
  name: string
  scope: PromotionScope
  kind: PromotionKind
  value: number
  /** Datas no calendário da loja, AAAA-MM-DD; o último dia vale até o fim. */
  startsOn: string
  endsOn: string | null
  targetIds: string[]
}

export async function savePromotion(db: Db, store: { id: string; timeZone: string }, id: string | null, input: PromotionInput) {
  const fail = (message: string) => new DomainError('PROMOCAO', message)
  if (input.kind === 'PERCENT' && (input.value < 1 || input.value > 99)) throw fail('O desconto precisa ficar entre 1% e 99%.')
  if (input.value < 1) throw fail('Informe o valor da promoção.')
  if (input.kind === 'PRICE' && input.scope !== 'PRODUCTS') throw fail('Preço fixo só vale para produtos escolhidos.')
  if (input.endsOn && input.endsOn < input.startsOn) throw fail('O fim precisa ser depois do início.')
  const targetIds = input.scope === 'STORE' ? [] : [...new Set(input.targetIds)]
  if (input.scope !== 'STORE' && targetIds.length === 0) {
    throw fail(input.scope === 'PRODUCTS' ? 'Escolha ao menos um produto.' : 'Escolha ao menos uma categoria.')
  }

  await db.transaction(async (tx) => {
    if (targetIds.length > 0) {
      const table = input.scope === 'PRODUCTS' ? products : categories
      const found = await tx.select({ id: table.id }).from(table).where(and(eq(table.storeId, store.id), inArray(table.id, targetIds)))
      if (found.length !== targetIds.length) throw fail('Um dos itens escolhidos não existe mais. Atualize a tela.')
    }
    if (input.kind !== 'PERCENT') {
      const where = input.scope === 'STORE' ? undefined : inArray(input.scope === 'PRODUCTS' ? products.id : products.categoryId, targetIds)
      const [cheapest] = await tx
        .select({ name: products.name, priceCents: products.priceCents })
        .from(products)
        .where(and(eq(products.storeId, store.id), where, lte(products.priceCents, input.value)))
        .limit(1)
      if (cheapest) throw fail(`${cheapest.name} já custa isso ou menos. Diminua o valor ou tire esse produto.`)
    }
    const values = {
      name: input.name,
      scope: input.scope,
      kind: input.kind,
      value: input.value,
      startsAt: sql`(${input.startsOn}::date::timestamp at time zone ${store.timeZone})`,
      endsAt: input.endsOn ? sql`((${input.endsOn}::date + 1)::timestamp at time zone ${store.timeZone})` : null,
    }
    let promotionId = id
    if (id) {
      const updated = await tx.update(promotions).set(values).where(and(eq(promotions.id, id), eq(promotions.storeId, store.id))).returning()
      if (updated.length === 0) throw fail('Promoção não encontrada.')
      await tx.delete(promotionTargets).where(eq(promotionTargets.promotionId, id))
    } else {
      const [created] = await tx.insert(promotions).values({ ...values, storeId: store.id }).returning()
      promotionId = created.id
    }
    if (targetIds.length > 0) {
      await tx.insert(promotionTargets).values(
        targetIds.map((target) => ({
          storeId: store.id,
          promotionId: promotionId!,
          ...(input.scope === 'PRODUCTS' ? { productId: target } : { categoryId: target }),
        }))
      )
    }
  })
}
