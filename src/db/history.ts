/** Vendas fictícias dos últimos 60 dias nas lojas de exemplo, para o dashboard ter números.
 *  Só acrescenta pedidos: não altera produtos nem configurações. */
import { and, eq, inArray, lt, sql } from 'drizzle-orm'
import { pathToFileURL } from 'node:url'
import { createDb, type Db } from './client'
import { orderItems, orders, products, stores } from './schema'

const NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabi', 'Hugo', 'Íris', 'João', 'Karen', 'Lucas']
const HOURS = [11, 12, 12, 13, 14, 18, 19, 19, 20, 20, 21, 22]
const METHODS = ['PIX', 'PIX', 'PIX', 'CREDIT_CARD', 'CREDIT_CARD', 'CASH', 'DEBIT_CARD'] as const

export async function addHistory(db: Db, slugs: string[]) {
  // Sorteio com semente fixa: os números saem sempre iguais.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]

  for (const store of await db.select().from(stores).where(inArray(stores.slug, slugs))) {
    await db.transaction(async (tx) => {
      const [old] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.storeId, store.id), lt(orders.createdAt, sql`now() - interval '20 days'`)))
        .limit(1)
      if (old) return
      const menu = await tx.select().from(products).where(eq(products.storeId, store.id))
      if (menu.length === 0) return
      const now = Date.now()
      const drafts = Array.from({ length: 60 }, (_, daysAgo) => {
        const weekend = [0, 5, 6].includes(new Date(now - daysAgo * 86_400_000).getUTCDay())
        const amount = Math.round((5 + random() * 5) * (weekend ? 1.7 : 1) * (1.25 - daysAgo / 120))
        return Array.from({ length: amount }, () => {
          const at = new Date(now - daysAgo * 86_400_000)
          at.setUTCHours(pick(HOURS) + 3, Math.floor(random() * 60), 0, 0)
          return at
        })
      })
        .flat()
        .filter((at) => at.getTime() < now - 45 * 60_000)
        .sort((a, b) => a.getTime() - b.getTime())
      const [{ last }] = await tx
        .update(stores)
        .set({ lastOrderNumber: sql`${stores.lastOrderNumber} + ${drafts.length}` })
        .where(eq(stores.id, store.id))
        .returning({ last: stores.lastOrderNumber })
      const rows = drafts.map((createdAt, index) => {
        const lines = [...new Set([menu[Math.floor(random() ** 1.8 * menu.length)], pick(menu)])].map((product) => {
          const quantity = random() > 0.75 ? 2 : 1
          return { product, quantity, totalCents: product.priceCents * quantity }
        })
        const subtotalCents = lines.reduce((sum, l) => sum + l.totalCents, 0)
        const client = Math.floor(random() ** 1.5 * 90)
        return {
          lines,
          order: {
            id: crypto.randomUUID(), storeId: store.id, number: last - drafts.length + index + 1,
            trackingCode: crypto.randomUUID(), idempotencyKey: crypto.randomUUID(),
            status: random() > 0.05 ? ('DELIVERED' as const) : ('CANCELLED' as const),
            paymentMethod: pick(METHODS), fulfillmentType: 'PICKUP' as const,
            customerName: `${NAMES[client % NAMES.length]} (exemplo)`, customerPhone: `829990000${String(client).padStart(2, '0')}`,
            subtotalCents, discountCents: 0, deliveryFeeCents: 0, totalCents: subtotalCents, createdAt,
          },
        }
      })
      await tx.insert(orders).values(rows.map((r) => r.order))
      await tx.insert(orderItems).values(
        rows.flatMap((r) =>
          r.lines.map((l) => ({
            storeId: store.id, orderId: r.order.id, productId: l.product.id, productName: l.product.name,
            quantity: l.quantity, unitPriceCents: l.product.priceCents, totalCents: l.totalCents,
          }))
        )
      )
      console.log(`${store.name}: ${rows.length} pedidos de exemplo`)
    })
  }
}

export const DEMO_SLUGS = ['folhaviva', 'brasa']

export function localUrl() {
  const url = process.env.DATABASE_URL ?? ''
  if (!['localhost', '127.0.0.1'].includes(URL.parse(url)?.hostname ?? '')) {
    throw new Error('Dados de exemplo só entram em banco local.')
  }
  return url
}

async function main() {
  const { db, close } = createDb(localUrl())
  await addHistory(db, DEMO_SLUGS).finally(close)
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) void main()
