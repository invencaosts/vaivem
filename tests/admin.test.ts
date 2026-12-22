import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { categories, orderItems, orders, products, stores } from '../src/db/schema'
import { deleteCategory, moveCategory } from '../src/server/categories'
import { getDashboard } from '../src/server/dashboard'
import { close, db, prepare } from './db'

beforeAll(prepare)
afterAll(close)
let store: typeof stores.$inferSelect
let list: (typeof categories.$inferSelect)[]
let productId: string

beforeEach(async () => {
  await db.delete(orderItems)
  await db.delete(products)
  await db.delete(stores)
  ;[store] = await db.insert(stores).values({ slug: 'painel-teste', name: 'Teste' }).returning()
  list = await db
    .insert(categories)
    .values(['a', 'b', 'c'].map((slug, position) => ({ storeId: store.id, name: slug, slug, position })))
    .returning()
  ;[{ id: productId }] = await db
    .insert(products)
    .values({ storeId: store.id, categoryId: list[0].id, name: 'Item', slug: 'item', priceCents: 1000 })
    .returning()
})

const slugs = async () =>
  (await db.select().from(categories).where(eq(categories.storeId, store.id)).orderBy(categories.position)).map((c) => c.slug)

it('reordena categorias e ignora movimento além da ponta', async () => {
  await moveCategory(db, store.id, list[2].id, 'up')
  expect(await slugs()).toEqual(['a', 'c', 'b'])
  await moveCategory(db, store.id, list[0].id, 'up')
  expect(await slugs()).toEqual(['a', 'c', 'b'])
})

it('só exclui categoria com produtos se eles forem para outra da mesma loja', async () => {
  await expect(deleteCategory(db, store.id, list[0].id, null)).rejects.toMatchObject({ code: 'CATEGORIA' })
  const [other] = await db.insert(stores).values({ slug: 'outra-loja', name: 'Outra' }).returning()
  const [foreign] = await db.insert(categories).values({ storeId: other.id, name: 'x', slug: 'x' }).returning()
  await expect(deleteCategory(db, store.id, list[0].id, foreign.id)).rejects.toMatchObject({ code: 'CATEGORIA' })
  await expect(deleteCategory(db, other.id, list[0].id, null)).rejects.toMatchObject({ code: 'CATEGORIA' })
  await deleteCategory(db, store.id, list[0].id, list[1].id)
  expect(await slugs()).toEqual(['b', 'c'])
  const [product] = await db.select().from(products).where(eq(products.id, productId))
  expect(product.categoryId).toBe(list[1].id)
})

it('dashboard soma vendas, separa cancelados e reconhece cliente antigo', async () => {
  let number = 0
  const order = async (daysAgo: number, totalCents: number, phone: string, status: 'DELIVERED' | 'CANCELLED' | 'PENDING') => {
    const [row] = await db
      .insert(orders)
      .values({
        storeId: store.id, number: ++number, trackingCode: crypto.randomUUID(), idempotencyKey: crypto.randomUUID(),
        status, paymentMethod: 'PIX', fulfillmentType: 'PICKUP', customerName: 'C', customerPhone: phone,
        subtotalCents: totalCents, discountCents: 0, deliveryFeeCents: 0, totalCents,
        createdAt: new Date(Date.now() - daysAgo * 86_400_000 - 1000),
      })
      .returning()
    await db.insert(orderItems).values({
      storeId: store.id, orderId: row.id, productId, productName: 'Item', quantity: 2, unitPriceCents: totalCents / 2, totalCents,
    })
  }
  await order(1, 5000, '1', 'DELIVERED')
  await order(2, 3000, '2', 'PENDING')
  await order(3, 9000, '3', 'CANCELLED')
  await order(10, 4000, '1', 'DELIVERED')
  const data = await getDashboard(db, store, '7d')
  expect(data.current).toEqual({ salesCents: 8000, orders: 2, cancelled: 1 })
  expect(data.previous).toEqual({ salesCents: 4000, orders: 1, cancelled: 0 })
  expect(data.series).toHaveLength(7)
  expect(data.series.reduce((sum, d) => sum + d.salesCents, 0)).toBe(8000)
  expect(data.customers).toEqual({ total: 2, returning: 1 })
  expect(data.top[0]).toMatchObject({ name: 'Item', quantity: 4, salesCents: 8000 })
  expect(data.now.waiting).toBe(1)
})
