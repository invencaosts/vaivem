import { createHash, randomBytes, randomInt } from 'node:crypto'
import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm'
import type { Db, Tx } from '../db/client'
import { customerSessions, customers, orders, phoneCodes, type stores } from '../db/schema'
import { checkSend, storeLimits, type SendCounts } from '../domain/send-limits'
import { isValidBrazilianPhone, normalizeBrazilianPhone } from '../domain/input'

type Store = Pick<typeof stores.$inferSelect, 'id' | 'name' | 'whatsappSince'>
const CODE_MINUTES = 10
const MAX_ATTEMPTS = 5
export const SESSION_DAYS = 90
export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

async function countSends(db: Db | Tx, storeId: string, phone: string, ipHash: string): Promise<SendCounts> {
  const since = (interval: string) => sql`${phoneCodes.createdAt} > now() - ${interval}::interval`
  const mine = eq(phoneCodes.storeId, storeId)
  const toPhone = and(mine, eq(phoneCodes.phone, phone))
  const count = (where: ReturnType<typeof and>) => sql<number>`(count(*) filter (where ${where}))::int`
  const [row] = await db
    .select({
      secondsSinceLastToPhone: sql<number | null>`extract(epoch from now() - max(${phoneCodes.createdAt}) filter (where ${toPhone}))::float`,
      phoneHour: count(and(toPhone, since('1 hour'))),
      phoneDay: count(toPhone),
      ipHour: count(and(eq(phoneCodes.ipHash, ipHash), since('1 hour'))),
      storeMinute: count(and(mine, since('1 minute'))),
      storeHour: count(and(mine, since('1 hour'))),
      storeDay: count(mine),
    })
    .from(phoneCodes)
    .where(and(since('1 day'), sql`(${mine} or ${eq(phoneCodes.ipHash, ipHash)})`))
  return row
}

export type RequestCodeResult = { ok: true } | { ok: false; error: string }

export async function requestCode(
  db: Db,
  store: Store,
  input: { phone: string; ip: string },
  send: (phone: string, text: string) => Promise<'sent' | 'no-whatsapp'>
): Promise<RequestCodeResult> {
  if (!isValidBrazilianPhone(input.phone)) return { ok: false, error: 'Informe o WhatsApp com DDD.' }
  const phone = normalizeBrazilianPhone(input.phone)
  const ipHash = sha256(`${store.id}:${input.ip}`)
  const code = String(randomInt(1_000_000)).padStart(6, '0')

  const block = await db.transaction(async (tx) => {
    // Conta e reserva em fila por loja: pedidos simultâneos não furam o limite.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`codigo:${store.id}`}, 0))`)
    const blocked = checkSend(await countSends(tx, store.id, phone, ipHash), storeLimits(store.whatsappSince))
    if (blocked) return blocked
    // Só o código mais novo vale.
    await tx
      .update(phoneCodes)
      .set({ expiresAt: sql`now()` })
      .where(and(eq(phoneCodes.storeId, store.id), eq(phoneCodes.phone, phone), gt(phoneCodes.expiresAt, sql`now()`)))
    await tx.insert(phoneCodes).values({
      storeId: store.id,
      phone,
      ipHash,
      codeHash: sha256(`${store.id}:${phone}:${code}`),
      expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
    })
    await tx.delete(phoneCodes).where(lt(phoneCodes.createdAt, sql`now() - interval '7 days'`))
    return null
  })
  if (block) return { ok: false, error: block }

  // A tentativa já conta no limite, mesmo que o envio falhe.
  const result = await send(
    phone,
    `*${store.name}*: seu código de acesso é\n\n*${code}*\n\nUse só na página da loja. Vale por ${CODE_MINUTES} minutos.\n\n⚠️ *Não foi você que pediu?* Desconsidere esta mensagem e não passe este código para ninguém. Sem ele, ninguém entra na sua conta.`
  )
  return result === 'sent' ? { ok: true } : { ok: false, error: 'Esse número não tem WhatsApp. Confira e tente de novo.' }
}

export async function verifyCode(db: Db, storeId: string, rawPhone: string, code: string) {
  const phone = normalizeBrazilianPhone(rawPhone)
  // Sem lançar erro aqui dentro: a tentativa errada precisa ficar gravada.
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(phoneCodes)
      .where(
        and(
          eq(phoneCodes.storeId, storeId),
          eq(phoneCodes.phone, phone),
          isNull(phoneCodes.usedAt),
          gt(phoneCodes.expiresAt, sql`now()`)
        )
      )
      .orderBy(desc(phoneCodes.createdAt))
      .limit(1)
      .for('update')
    if (!row || row.attempts >= MAX_ATTEMPTS) return { ok: false as const, error: 'Esse código não vale mais. Peça outro.' }
    if (row.codeHash !== sha256(`${storeId}:${phone}:${code}`)) {
      await tx.update(phoneCodes).set({ attempts: row.attempts + 1 }).where(eq(phoneCodes.id, row.id))
      return { ok: false as const, error: 'Código errado. Confira a mensagem no WhatsApp.' }
    }
    await tx.update(phoneCodes).set({ usedAt: new Date() }).where(eq(phoneCodes.id, row.id))
    const [customer] = await tx
      .insert(customers)
      .values({ storeId, phone })
      .onConflictDoUpdate({ target: [customers.storeId, customers.phone], set: { phone } })
      .returning()
    // Número provado: os pedidos feitos com ele sem entrar passam para a conta, e o último completa o cadastro.
    await tx
      .update(orders)
      .set({ customerId: customer.id })
      .where(and(eq(orders.storeId, storeId), eq(orders.customerPhone, phone), isNull(orders.customerId)))
    if (!customer.name) {
      const mine = eq(orders.customerId, customer.id)
      const [last] = await tx.select().from(orders).where(mine).orderBy(desc(orders.createdAt)).limit(1)
      const [delivered] = await tx.select().from(orders).where(and(mine, eq(orders.fulfillmentType, 'DELIVERY'))).orderBy(desc(orders.createdAt)).limit(1)
      if (last) {
        const profile = { name: last.customerName, address: delivered?.address ?? null }
        await tx.update(customers).set(profile).where(eq(customers.id, customer.id))
        Object.assign(customer, profile)
      }
    }
    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000)
    await tx.delete(customerSessions).where(lt(customerSessions.expiresAt, new Date()))
    await tx.insert(customerSessions).values({ tokenHash: sha256(token), customerId: customer.id, expiresAt })
    return { ok: true as const, customer, token, expiresAt }
  })
}
