import 'server-only'
import { and, asc, desc, eq, gte, inArray, notInArray, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import { can } from '@/domain/access'
import { categories, orderHistory, orderItems, orders, products, users, type stores } from '@/db/schema'
import { bestPromotionalPrice } from '@/domain/promotions'
import { listOptionGroups } from './options'
import { getActivePromotions } from './promotions'

type Store = typeof stores.$inferSelect

export async function getOrderBoard(store: Store) {
  const db = getDb()
  const today = sql<Date>`date_trunc('day', now() at time zone ${store.timeZone}) at time zone ${store.timeZone}`
  const closed = ['DELIVERED', 'CANCELLED', 'REJECTED'] as const
  const [open, finished, team] = await Promise.all([
    db
      .select()
      .from(orders)
      .where(and(eq(orders.storeId, store.id), notInArray(orders.status, [...closed])))
      .orderBy(asc(orders.createdAt)),
    db
      .select()
      .from(orders)
      .where(
        and(eq(orders.storeId, store.id), inArray(orders.status, [...closed]), gte(orders.createdAt, today))
      )
      .orderBy(desc(orders.createdAt)),
    db.select().from(users).where(eq(users.storeId, store.id)).orderBy(asc(users.createdAt), asc(users.id)),
  ])
  const ids = open.map((o) => o.id)
  const items = ids.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
    : []
  const couriers = team.map((user, tone) => ({ id: user.id, name: user.name, tone }))
  return {
    open: open.map((order) => ({ ...order, items: items.filter((i) => i.orderId === order.id) })),
    finished,
    couriers: new Map(couriers.map((c) => [c.id, c])),
    /** Quem pode levar um pedido agora, com entregadores antes do resto da equipe. */
    available: team
      .map((user, index) => ({ user, courier: couriers[index] }))
      .filter(({ user }) => user.active && can(user, 'deliveries'))
      .sort((a, b) => Number(b.user.role === 'COURIER') - Number(a.user.role === 'COURIER') || a.user.name.localeCompare(b.user.name, 'pt-BR'))
      .map(({ user, courier }) => ({
        ...courier,
        isCourier: user.role === 'COURIER',
        load: open.filter((o) => o.courierId === user.id && o.status === 'OUT_FOR_DELIVERY').map((o) => o.number),
      })),
    readAt: Date.now(),
  }
}

export async function getCatalog(storeId: string) {
  const db = getDb()
  const [groups, items, promos, optionList] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(eq(categories.storeId, storeId))
      .orderBy(asc(categories.position), asc(categories.name)),
    db
      .select()
      .from(products)
      .where(eq(products.storeId, storeId))
      .orderBy(asc(products.position), asc(products.name)),
    getActivePromotions(db, storeId),
    listOptionGroups(db, storeId),
  ])
  return {
    categories: groups,
    optionGroups: optionList.map(({ id, name }) => ({ id, name })),
    products: items.map((item) => ({
      ...item,
      promoCents: bestPromotionalPrice(promos, item),
      groupIds: optionList.filter((g) => g.productIds.includes(item.id)).map((g) => g.id),
    })),
  }
}

/** Tudo sobre um pedido, para a janela de detalhes. */
export async function getOrderDetails(storeId: string, id: string) {
  const db = getDb()
  const [row] = await db
    .select({ order: orders, courier: users.name })
    .from(orders)
    .leftJoin(users, eq(users.id, orders.courierId))
    .where(and(eq(orders.id, id), eq(orders.storeId, storeId)))
  if (!row) return null
  const [items, history, [customer]] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)),
    db.select().from(orderHistory).where(eq(orderHistory.orderId, id)).orderBy(asc(orderHistory.at)),
    db
      .select({
        orders: sql<number>`count(*)::int`,
        spentCents: sql<number>`coalesce(sum(${orders.totalCents}) filter (where ${orders.status} = 'DELIVERED'), 0)::int`,
      })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), eq(orders.customerPhone, row.order.customerPhone))),
  ])
  return { ...row, items, history, customer }
}
export type OrderDetails = NonNullable<Awaited<ReturnType<typeof getOrderDetails>>>
