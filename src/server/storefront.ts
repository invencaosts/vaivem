import 'server-only'
import { cache } from 'react'
import { and, asc, desc, eq, getTableColumns, gte, notInArray, sql } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  businessHours,
  categories,
  deliveryRegions,
  orderHistory,
  orderItems,
  orders,
  products,
  stores,
} from '@/db/schema'
import type { OptionGroup } from '@/domain/options'
import { bestPromotionalPrice } from '@/domain/promotions'
import { computeEffectivePrice } from '@/domain/pricing'
import { computeStoreOpenState } from '@/domain/store-hours'
import { getOptionsByProduct } from './options'
import { getActivePromotions } from './promotions'

export const getStore = cache(async (slug: string) => {
  const [store] = await getDb()
    .select()
    .from(stores)
    .where(and(eq(stores.slug, slug), eq(stores.active, true)))
  return store ?? null
})

export async function isStoreOpen(store: typeof stores.$inferSelect) {
  const hours = await getDb().select().from(businessHours).where(eq(businessHours.storeId, store.id))
  const state = computeStoreOpenState(hours, store.timeZone)
  if (!store.acceptingOrders) return { open: false, nextOpensAt: null }
  return state
}

export interface MenuProduct {
  id: string
  slug: string
  name: string
  description: string | null
  imageUrl: string | null
  priceCents: number
  oldPriceCents: number | null
  stock: number | null
  groups: OptionGroup[]
}
export interface MenuCategory {
  id: string
  slug: string
  name: string
  products: MenuProduct[]
}

export const getMenu = cache(async (storeId: string): Promise<MenuCategory[]> => {
  const db = getDb()
  const [groups, items, active, optionsOf] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(and(eq(categories.storeId, storeId), eq(categories.active, true)))
      .orderBy(asc(categories.position), asc(categories.name)),
    db
      .select()
      .from(products)
      .where(and(eq(products.storeId, storeId), eq(products.active, true)))
      .orderBy(asc(products.position), asc(products.name)),
    getActivePromotions(db, storeId),
    getOptionsByProduct(db, storeId),
  ])
  return groups
    .map((group) => ({
      id: group.id,
      slug: group.slug,
      name: group.name,
      products: items
        .filter((item) => item.categoryId === group.id)
        .map((item) => {
          const price = computeEffectivePrice(item.priceCents, bestPromotionalPrice(active, item))
          return {
            id: item.id,
            slug: item.slug,
            name: item.name,
            description: item.description,
            imageUrl: item.imageUrl,
            priceCents: price.effectivePriceCents,
            oldPriceCents: price.onPromotion ? price.salePriceCents : null,
            stock: item.stock,
            groups: optionsOf.get(item.id) ?? [],
          }
        }),
    }))
    .filter((group) => group.products.length > 0)
})

export async function getRegions(storeId: string) {
  return getDb()
    .select({
      id: deliveryRegions.id,
      name: deliveryRegions.name,
      city: deliveryRegions.city,
      state: deliveryRegions.state,
      feeCents: deliveryRegions.feeCents,
      wholeCity: deliveryRegions.wholeCity,
      latitude: deliveryRegions.latitude,
      longitude: deliveryRegions.longitude,
    })
    .from(deliveryRegions)
    .where(and(eq(deliveryRegions.storeId, storeId), eq(deliveryRegions.active, true)))
    .orderBy(desc(deliveryRegions.wholeCity), asc(deliveryRegions.name))
}

export async function getOrderByCode(storeId: string, code: string) {
  const db = getDb()
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.storeId, storeId), eq(orders.trackingCode, code)))
  if (!order) return null
  const [items, history] = await Promise.all([
    db
      .select({ ...getTableColumns(orderItems), imageUrl: products.imageUrl })
      .from(orderItems)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, order.id)),
    db.select().from(orderHistory).where(eq(orderHistory.orderId, order.id)).orderBy(asc(orderHistory.at)),
  ])
  return { order, items, history }
}

/** Ids dos mais pedidos nos últimos 30 dias. */
export async function getPopularIds(storeId: string, limit = 5): Promise<string[]> {
  const quantity = sql`sum(${orderItems.quantity})`
  const rows = await getDb()
    .select({ id: orderItems.productId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(
      and(
        eq(orders.storeId, storeId),
        gte(orders.createdAt, sql`now() - interval '30 days'`),
        notInArray(orders.status, ['CANCELLED', 'REJECTED'])
      )
    )
    .groupBy(orderItems.productId)
    .orderBy(sql`${quantity} desc`, orderItems.productId)
    .limit(limit)
  return rows.map((row) => row.id)
}

export async function getHours(storeId: string) {
  return getDb().select().from(businessHours).where(eq(businessHours.storeId, storeId))
}
