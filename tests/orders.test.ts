import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { categories, orderHistory, orderItems, orders, products, stores } from '../src/db/schema'
import { advanceOrder, createOrder, transitionOrder } from '../src/server/orders'
import { listOptionGroups, saveOptionGroup } from '../src/server/options'
import { addStock } from '../src/server/stock'
import { savePromotion } from '../src/server/promotions'
import { close, db, prepare } from './db'

let storeId: string
let otherStoreId: string
let productId: string
let otherProductId: string
beforeAll(prepare)
afterAll(close)
beforeEach(async () => {
  await db.delete(orderItems)
  await db.delete(products)
  await db.delete(stores)
  const seed = async (slug: string) => {
    const [shop] = await db
      .insert(stores)
      .values({ slug, name: slug, deliveryFeeCents: 900, minimumOrderCents: 1000 })
      .returning()
    const [category] = await db
      .insert(categories)
      .values({ storeId: shop.id, name: 'Pratos', slug: 'pratos' })
      .returning()
    const [product] = await db
      .insert(products)
      .values({
        storeId: shop.id, categoryId: category.id,
        name: 'Feijoada', slug: 'feijoada', priceCents: 3490, stock: 1,
      })
      .returning()
    return { shop, category, product }
  }
  const one = await seed('loja-um')
  const two = await seed('loja-dois')
  storeId = one.shop.id
  productId = one.product.id
  otherStoreId = two.shop.id
  otherProductId = two.product.id
})

const input = (extra = {}) => ({
  idempotencyKey: randomUUID(),
  customerName: 'Rafael',
  customerPhone: '(82) 99999-1234',
  fulfillmentType: 'DELIVERY' as const,
  address: {
    zipCode: '57000-000', street: 'Rua do Farol', number: '120',
    district: 'Farol', city: 'Maceió', state: 'AL',
  },
  paymentMethod: 'PIX' as const,
  items: [{ productId, quantity: 1 }],
  ...extra,
})
const stock = async () =>
  (await db.select().from(products).where(eq(products.id, productId)))[0].stock

it('recalcula preço promocional e taxa no servidor', async () => {
  await savePromotion(db, { id: storeId, timeZone: 'America/Maceio' }, null, {
    name: 'Oferta', scope: 'PRODUCTS', kind: 'PRICE', value: 3000, startsOn: '2026-01-01', endsOn: null, targetIds: [productId],
  })
  const order = await createOrder(db, storeId, input())
  expect(order).toMatchObject({
    subtotalCents: 3490, discountCents: 490, deliveryFeeCents: 900, totalCents: 3900,
  })
})

it('chamadas simultâneas com a mesma chave criam um pedido só', async () => {
  const same = input()
  const result = await Promise.all([1, 2, 3, 4].map(() => createOrder(db, storeId, same)))
  expect(new Set(result.map((o) => o.id)).size).toBe(1)
  expect(await stock()).toBe(0)
})

it('dois clientes disputando a última unidade: só um leva', async () => {
  const result = await Promise.allSettled([createOrder(db, storeId, input()), createOrder(db, storeId, input())])
  expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(await stock()).toBe(0)
})

it('linhas repetidas do mesmo produto somam na checagem de estoque', async () => {
  const items = [{ productId, quantity: 1 }, { productId, quantity: 1 }]
  await expect(createOrder(db, storeId, input({ items }))).rejects.toMatchObject({ code: 'SEM_ESTOQUE' })
})

it('recusar devolve o estoque uma vez e registra histórico', async () => {
  const order = await createOrder(db, storeId, input())
  await transitionOrder(db, storeId, order.id, 'REJECTED', 'sem gás')
  await transitionOrder(db, storeId, order.id, 'REJECTED')
  expect(await stock()).toBe(1)
  expect(await db.select().from(orderHistory)).toHaveLength(2)
  await expect(transitionOrder(db, storeId, order.id, 'CONFIRMED')).rejects.toMatchObject({
    code: 'TRANSICAO_INVALIDA',
  })
})

it('bloqueia loja pausada, pedido mínimo e pagamento não aceito', async () => {
  await expect(createOrder(db, storeId, input({ paymentMethod: 'CREDIT_CARD' }))).rejects.toMatchObject({
    code: 'PAGAMENTO_INDISPONIVEL',
  })
  await db.update(stores).set({ minimumOrderCents: 5000 })
  await expect(createOrder(db, storeId, input())).rejects.toMatchObject({ code: 'ABAIXO_DO_MINIMO' })
  await db.update(stores).set({ acceptingOrders: false })
  await expect(createOrder(db, storeId, input())).rejects.toMatchObject({ code: 'LOJA_FECHADA' })
})

it('uma loja não vende nem altera dados de outra', async () => {
  const items = [{ productId: otherProductId, quantity: 1 }]
  await expect(createOrder(db, storeId, input({ items }))).rejects.toMatchObject({
    code: 'PRODUTO_INDISPONIVEL',
  })
  const order = await createOrder(db, storeId, input())
  await expect(transitionOrder(db, otherStoreId, order.id, 'CONFIRMED')).rejects.toMatchObject({
    code: 'PEDIDO_NAO_ENCONTRADO',
  })
  // O próprio banco recusa a mistura, mesmo com erro no código.
  await expect(
    db.insert(orderItems).values({
      storeId: otherStoreId, orderId: order.id, productId: otherProductId,
      productName: 'x', quantity: 1, unitPriceCents: 1, totalCents: 1,
    })
  ).rejects.toThrow()
})

it('numeração é própria de cada loja e sem repetição', async () => {
  await db.update(products).set({ stock: null })
  const many = await Promise.all([1, 2, 3].map(() => createOrder(db, storeId, input())))
  expect(many.map((o) => o.number).sort()).toEqual([1, 2, 3])
  const items = [{ productId: otherProductId, quantity: 1 }]
  expect((await createOrder(db, otherStoreId, input({ items }))).number).toBe(1)
})

it('não cria pedido com total diferente do que o cliente viu', async () => {
  await expect(
    createOrder(db, storeId, input({ expectedTotalCents: 100 }))
  ).rejects.toMatchObject({ code: 'TOTAL_MUDOU' })
  expect(await stock()).toBe(1)
})

it('avança várias etapas registrando cada uma e recusa voltar', async () => {
  const order = await createOrder(db, storeId, input())
  await expect(advanceOrder(db, otherStoreId, order.id, 'READY')).rejects.toMatchObject({ code: 'PEDIDO_NAO_ENCONTRADO' })
  expect((await advanceOrder(db, storeId, order.id, 'READY')).status).toBe('READY')
  const history = await db.select().from(orderHistory).where(eq(orderHistory.orderId, order.id))
  expect(history.map((h) => h.to).sort()).toEqual(['CONFIRMED', 'PENDING', 'PREPARING', 'READY'])
  await expect(advanceOrder(db, storeId, order.id, 'PREPARING')).rejects.toMatchObject({ code: 'TRANSICAO_INVALIDA' })
})

it('promoção da loja toda vale no pedido e não se soma', async () => {
  const shop = { id: storeId, timeZone: 'America/Maceio' }
  const base = { name: 'x', startsOn: '2026-01-01', endsOn: null, targetIds: [] as string[] }
  await savePromotion(db, shop, null, { ...base, scope: 'STORE', kind: 'PERCENT', value: 10 })
  await savePromotion(db, shop, null, { ...base, scope: 'PRODUCTS', kind: 'AMOUNT', value: 490, targetIds: [productId] })
  expect((await createOrder(db, storeId, input())).subtotalCents - (await db.select().from(orders))[0].discountCents).toBe(3000)
  await expect(savePromotion(db, shop, null, { ...base, scope: 'PRODUCTS', kind: 'PRICE', value: 100, targetIds: [otherProductId] })).rejects.toThrow('não existe')
  await expect(savePromotion(db, shop, null, { ...base, scope: 'STORE', kind: 'AMOUNT', value: 9900 })).rejects.toThrow('já custa')
})

it('entrada em lote soma ao estoque, liga o controle e é tudo ou nada', async () => {
  const [free] = await db
    .insert(products)
    .values({ storeId, categoryId: (await db.select().from(products).where(eq(products.id, productId)))[0].categoryId, name: 'Suco', slug: 'suco', priceCents: 500 })
    .returning()
  await addStock(db, storeId, [{ productId, quantity: 5 }, { productId: free.id, quantity: 2 }, { productId, quantity: 1 }])
  expect(await stock()).toBe(7)
  expect((await db.select().from(products).where(eq(products.id, free.id)))[0].stock).toBe(2)
  await expect(addStock(db, storeId, [{ productId, quantity: 5 }, { productId: otherProductId, quantity: 1 }])).rejects.toThrow('não existe')
  expect(await stock()).toBe(7)
})

it('adicionais: soma no preço, exige o obrigatório, guarda o nome e não aceita de outro produto', async () => {
  const group = { name: 'Ponto', min: 1, max: 1, productIds: [productId], options: [{ id: null, name: 'Ao ponto', priceCents: 0, active: true }, { id: null, name: 'Bem passado', priceCents: 250, active: true }] }
  await saveOptionGroup(db, storeId, null, group)
  await expect(saveOptionGroup(db, storeId, null, { ...group, productIds: [otherProductId] })).rejects.toThrow('não existe')
  await saveOptionGroup(db, otherStoreId, null, { ...group, productIds: [otherProductId] })
  const [mine] = await listOptionGroups(db, storeId)
  const [theirs] = await listOptionGroups(db, otherStoreId)
  const order = (optionIds: string[]) => createOrder(db, storeId, input({ items: [{ productId, quantity: 1, optionIds }] }))

  await expect(order([])).rejects.toThrow('Escolha: Ponto')
  await expect(order(mine.options.map((o) => o.id))).rejects.toThrow('no máximo 1')
  await expect(order([mine.options[0].id, theirs.options[0].id])).rejects.toThrow('não está mais disponível')
  await savePromotion(db, { id: storeId, timeZone: 'America/Maceio' }, null, {
    name: 'Oferta', scope: 'STORE', kind: 'PERCENT', value: 10, startsOn: '2026-01-01', endsOn: null, targetIds: [],
  })
  const placed = await order([mine.options[1].id])
  expect(placed).toMatchObject({ subtotalCents: 3740, discountCents: 349, totalCents: 3141 + 250 + 900 })

  await saveOptionGroup(db, storeId, mine.id, { ...group, options: [{ ...mine.options[0], name: 'No ponto' }] })
  const [after] = await listOptionGroups(db, storeId)
  expect(after.options).toMatchObject([{ id: mine.options[0].id, name: 'No ponto' }])
  expect((await db.select().from(orderItems))[0].options).toMatchObject([{ name: 'Bem passado', group: 'Ponto', priceCents: 250 }])
})
