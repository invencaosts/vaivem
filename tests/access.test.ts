import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { customers, orders, phoneCodes, stores, users } from '../src/db/schema'
import { requestCode, verifyCode } from '../src/server/customer-login'
import { assignCourier, claimDeliveries, claimDelivery, finishDelivery, getDeliveries, ordersOnRoad, planCourierRoute } from '../src/server/deliveries'
import { deleteUser, saveUser } from '../src/server/users'
import { close, db, prepare } from './db'

let store: typeof stores.$inferSelect
let master: string
beforeAll(prepare)
afterAll(close)
beforeEach(async () => {
  await db.delete(orders)
  await db.delete(stores)
  ;[store] = await db.insert(stores).values({ slug: 'loja', name: 'Loja', whatsappOnline: true, whatsappSince: new Date() }).returning()
  master = await addUser('master@x.com', 'MASTER')
})
async function addUser(email: string, role: 'MASTER' | 'COURIER') {
  const [u] = await db.insert(users).values({ storeId: store.id, name: email, email, role, permissions: role === 'MASTER' ? [] : ['deliveries'], passwordHash: 'x' }).returning()
  return u.id
}
const person = { name: 'Ana', email: 'ana@x.com', role: 'ATTENDANT' as const, permissions: ['orders' as const], active: true, password: 'senha-boa' }

it('master cria usuário, mas não se rebaixa nem se exclui', async () => {
  await saveUser(db, store.id, master, null, person)
  await expect(saveUser(db, store.id, master, null, person)).rejects.toThrow('Já existe')
  await expect(saveUser(db, store.id, master, null, { ...person, email: 'b@x.com', permissions: [] })).rejects.toThrow('ao menos')
  await expect(saveUser(db, store.id, master, master, { ...person, email: 'master@x.com' })).rejects.toThrow('próprio')
  await expect(deleteUser(db, store.id, master, master)).rejects.toThrow('próprio')
  const [other] = await db.insert(stores).values({ slug: 'outra', name: 'Outra' }).returning()
  const [ana] = await db.select().from(users).where(eq(users.email, 'ana@x.com'))
  await expect(deleteUser(db, other.id, master, ana.id)).rejects.toThrow('não encontrado')
  await deleteUser(db, store.id, master, ana.id)
})

it('entrega fica com um entregador só', async () => {
  const [one, two] = [await addUser('um@x.com', 'COURIER'), await addUser('dois@x.com', 'COURIER')]
  const [order] = await db.insert(orders).values({
    storeId: store.id, number: 1, trackingCode: 'abc', idempotencyKey: randomUUID(), status: 'READY',
    paymentMethod: 'PIX', fulfillmentType: 'DELIVERY', customerName: 'Rafael', customerPhone: '79999991234',
    subtotalCents: 1000, discountCents: 0, deliveryFeeCents: 0, totalCents: 1000,
  }).returning()
  const results = await Promise.allSettled([claimDelivery(db, store.id, one, order.id), claimDelivery(db, store.id, two, order.id)])
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  const [winner, loser] = results[0].status === 'fulfilled' ? [one, two] : [two, one]
  expect(await getDeliveries(db, store.id, loser)).toHaveLength(0)
  await expect(finishDelivery(db, store.id, loser, order.id)).rejects.toThrow('Outro entregador')
  await finishDelivery(db, store.id, winner, order.id)
  expect((await db.select().from(orders))[0].status).toBe('DELIVERED')
})

const phone = '(79) 99999-1234'
const inbox: string[] = []
const send = async (_: string, text: string) => { inbox.push(text.match(/\d{6}/)![0]); return 'sent' as const }
const ask = (p = phone, ip = '1.1.1.1') => requestCode(db, store, { phone: p, ip }, send)
const age = (interval: string) => db.update(phoneCodes).set({ createdAt: sql`${phoneCodes.createdAt} - ${interval}::interval` })

it('código entra uma vez só e o anterior deixa de valer', async () => {
  inbox.length = 0
  expect(await ask()).toEqual({ ok: true })
  expect((await ask()).ok).toBe(false)
  await age('61 seconds')
  expect((await ask()).ok).toBe(true)
  if (inbox[0] !== inbox[1]) expect((await verifyCode(db, store.id, phone, inbox[0])).ok).toBe(false)
  expect((await verifyCode(db, store.id, phone, inbox[1])).ok).toBe(true)
  expect((await verifyCode(db, store.id, phone, inbox[1])).ok).toBe(false)
  expect(await db.select().from(customers)).toHaveLength(1)
})

it('cinco erros inutilizam o código', async () => {
  inbox.length = 0
  await ask()
  const wrong = inbox[0] === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) expect((await verifyCode(db, store.id, phone, wrong)).ok).toBe(false)
  expect((await verifyCode(db, store.id, phone, inbox[0])).ok).toBe(false)
})

it('pedidos simultâneos não furam o limite e a loja tem teto por hora', async () => {
  inbox.length = 0
  const burst = await Promise.all(Array.from({ length: 10 }, (_, i) => ask(`(79) 99999-00${10 + i}`, `10.0.0.${i}`)))
  expect(burst.filter((r) => r.ok)).toHaveLength(3)
  expect(inbox).toHaveLength(3)
  await db.insert(phoneCodes).values(Array.from({ length: 17 }, (_, i) => ({ storeId: store.id, phone: `7988888${1000 + i}`, ipHash: 'x', codeHash: 'x', expiresAt: new Date() })))
  await age('2 minutes')
  expect(await ask('(79) 98888-7777', '9.9.9.9')).toMatchObject({ ok: false, error: expect.stringContaining('sem entrar') })
})

it('entrar depois do pedido completa o cadastro e junta os pedidos do número', async () => {
  inbox.length = 0
  const address = { zipCode: '49400000', street: 'Rua A', number: '1', district: 'Centro', city: 'Lagarto', state: 'SE' as const, complement: null, reference: null }
  await db.insert(orders).values({
    storeId: store.id, number: 1, trackingCode: 'xyz', idempotencyKey: randomUUID(), paymentMethod: 'PIX', fulfillmentType: 'DELIVERY', address,
    customerName: 'Joana Reis', customerPhone: '79999991234', subtotalCents: 1000, discountCents: 0, deliveryFeeCents: 0, totalCents: 1000,
  })
  await ask()
  const result = await verifyCode(db, store.id, phone, inbox[0])
  expect(result).toMatchObject({ ok: true, customer: { name: 'Joana Reis', address } })
  expect((await db.select().from(orders))[0].customerId).not.toBeNull()
})

it('rota: ordena só as entregas da pessoa, grava a posição e deixa o endereço desconhecido por último', async () => {
  const one = await addUser('um@x.com', 'COURIER')
  const two = await addUser('dois@x.com', 'COURIER')
  const place = (street: string) => ({ zipCode: '49400000', street, number: '1', district: 'Centro', city: 'Lagarto', state: 'SE' as const, complement: null, reference: null })
  const rows = await db.insert(orders).values(
    ['3', '1', 'sumiu', '2', '9'].map((street, index) => ({
      storeId: store.id, number: index + 1, trackingCode: `rota-${index}`, idempotencyKey: randomUUID(), paymentMethod: 'PIX' as const,
      fulfillmentType: 'DELIVERY' as const, status: 'READY' as const, address: place(street),
      customerName: 'Ana', customerPhone: '79999990000', subtotalCents: 100, discountCents: 0, deliveryFeeCents: 0, totalCents: 100,
    }))
  ).returning()
  await claimDelivery(db, store.id, two, rows[4].id)
  expect(await claimDeliveries(db, store.id, one, rows.map((r) => r.id))).toMatchObject({ taken: 4, failed: [expect.stringContaining('Outro entregador')] })

  const asked: string[] = []
  const services = {
    locate: async ({ street }: { street: string }) => {
      asked.push(street)
      return street === 'sumiu' ? null : { latitude: 0, longitude: Number(street), exact: true }
    },
    matrix: async (points: { longitude: number }[]) => {
      const table = points.map((a) => points.map((b) => Math.abs(a.longitude - b.longitude) * 100))
      return { seconds: table, metres: table, estimated: false }
    },
    line: async () => [],
  }
  const route = await planCourierRoute(db, store, one, { latitude: 0, longitude: 0 }, services)
  expect(route).toMatchObject({ ids: [rows[1].id, rows[3].id, rows[0].id, rows[2].id], missing: [3], metres: 300 })
  expect((await getDeliveries(db, store.id, one)).map((o) => [o.number, o.routePosition])).toEqual([[2, 1], [4, 2], [1, 3], [3, 4]])
  await planCourierRoute(db, store, one, null, services)
  expect(asked).toEqual(['3', '1', 'sumiu', '2', 'sumiu'])
  await expect(planCourierRoute(db, store, master, null, services)).rejects.toThrow('nenhuma entrega')
})

it('loja escolhe o entregador: pede confirmação se já está na rua, também em escolhas simultâneas', async () => {
  const one = await addUser('um@x.com', 'COURIER')
  const two = await addUser('dois@x.com', 'COURIER')
  const [a, b, c, pickup] = await db.insert(orders).values(
    [1, 2, 3, 4].map((number) => ({
      storeId: store.id, number, trackingCode: `quem-${number}`, idempotencyKey: randomUUID(), paymentMethod: 'PIX' as const,
      fulfillmentType: number === 4 ? ('PICKUP' as const) : ('DELIVERY' as const), status: 'READY' as const,
      customerName: 'Ana', customerPhone: '79999990000', subtotalCents: 100, discountCents: 0, deliveryFeeCents: 0, totalCents: 100,
    }))
  ).returning()
  const results = await Promise.all([assignCourier(db, store.id, a.id, one, false), assignCourier(db, store.id, b.id, one, false)])
  expect(results.filter((r) => r === null)).toHaveLength(1)
  const waiting = results[0] === null ? b : a
  expect((await db.select().from(orders)).find((o) => o.id === waiting.id)).toMatchObject({ status: 'READY', courierId: null })
  expect(await assignCourier(db, store.id, waiting.id, one, true)).toBeNull()
  expect(await ordersOnRoad(db, store.id, one)).toEqual([1, 2])
  // Trocar de pessoa tira de uma e põe na outra.
  expect(await assignCourier(db, store.id, a.id, two, false)).toBeNull()
  expect((await getDeliveries(db, store.id, one)).filter((o) => o.mine).map((o) => o.number)).toEqual([2])
  expect((await getDeliveries(db, store.id, two)).filter((o) => o.mine).map((o) => o.number)).toEqual([1])
  await expect(assignCourier(db, store.id, pickup.id, two, true)).rejects.toThrow('retirar na loja')
  await db.update(users).set({ active: false }).where(eq(users.id, two))
  await expect(assignCourier(db, store.id, c.id, two, true)).rejects.toThrow('não tem acesso')
})
