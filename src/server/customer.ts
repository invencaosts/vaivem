import 'server-only'
import { cache } from 'react'
import { and, desc, eq, gt, inArray } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { getDb } from '@/db'
import { customerSessions, customers, orderItems, orders } from '@/db/schema'
import { sha256 } from './customer-login'

const COOKIE = 'cliente'

/** Cliente logado nesta loja. A sessão de outra loja não vale aqui. */
export const getCustomer = cache(async (storeId: string) => {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  const [row] = await getDb()
    .select({ id: customers.id, phone: customers.phone, name: customers.name, address: customers.address })
    .from(customerSessions)
    .innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(
      and(
        eq(customerSessions.tokenHash, sha256(token)),
        gt(customerSessions.expiresAt, new Date()),
        eq(customers.storeId, storeId)
      )
    )
  return row ?? null
})

export async function setCustomerCookie(token: string, expires: Date) {
  // Sem `domain`: o cookie vale só no endereço desta loja.
  ;(await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  })
}

export async function endCustomerSession() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) await getDb().delete(customerSessions).where(eq(customerSessions.tokenHash, sha256(token)))
  jar.delete(COOKIE)
}

export async function getCustomerOrders(customerId: string, limit = 30) {
  const db = getDb()
  const rows = await db.select().from(orders).where(eq(orders.customerId, customerId)).orderBy(desc(orders.createdAt)).limit(limit)
  const items = rows.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.id)))
    : []
  return rows.map((order) => ({
    code: order.trackingCode,
    number: order.number,
    at: order.createdAt.toISOString(),
    items: items
      .filter((i) => i.orderId === order.id)
      .map((i) => ({ productId: i.productId ?? '', quantity: i.quantity, notes: i.notes ?? '', options: i.options.map((o) => o.id) })),
  }))
}
