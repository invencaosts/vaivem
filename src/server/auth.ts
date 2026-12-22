import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cache } from 'react'
import { and, eq, gt, lt, sql } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getDb } from '@/db'
import { sessions, stores, users } from '@/db/schema'
import { can, homeFor, type Permission } from '@/domain/access'
import { hashPassword, verifyPassword } from './password'

const COOKIE = 'painel'
const DAYS = 30
const MAX_FAILURES = 8
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
let decoy: Promise<string> | undefined

export async function login(storeId: string, email: string, password: string): Promise<boolean> {
  const db = getDb()
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.storeId, storeId), eq(users.email, email.trim().toLowerCase())))
  // Confere uma senha falsa quando não há usuário, para o tempo não revelar quais e-mails existem.
  decoy ??= hashPassword('sem usuario')
  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoy))
  if (!user) return false
  if (!user.active || (user.lockedUntil && user.lockedUntil > new Date())) return false
  if (!valid) {
    await db
      .update(users)
      .set({
        failedLogins: sql`${users.failedLogins} + 1`,
        lockedUntil: sql`case when ${users.failedLogins} + 1 >= ${MAX_FAILURES} then now() + interval '5 minutes' end`,
      })
      .where(eq(users.id, user.id))
    return false
  }
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000)
  await db.update(users).set({ failedLogins: 0, lockedUntil: null }).where(eq(users.id, user.id))
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))
  await db.insert(sessions).values({ tokenHash: hash(token), userId: user.id, expiresAt })
  // Sem `domain`: o cookie vale só no subdomínio desta loja.
  ;(await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  })
  return true
}

export async function logout() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) await getDb().delete(sessions).where(eq(sessions.tokenHash, hash(token)))
  jar.delete(COOKIE)
}

/** Pessoa logada e a loja dela. A loja sempre sai da sessão, nunca de um dado enviado. */
export const getSession = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  const [row] = await getDb()
    .select({
      store: stores,
      user: { id: users.id, name: users.name, role: users.role, permissions: users.permissions },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(stores, eq(stores.id, users.storeId))
    .where(
      and(
        eq(sessions.tokenHash, hash(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.active, true),
        eq(stores.active, true)
      )
    )
  return row ?? null
})

export async function requireSession(slug: string) {
  const session = await getSession()
  if (!session || session.store.slug !== slug) redirect('/painel/login')
  return session
}

/** Use em toda página do painel, com a área dela: o layout não é refeito a cada navegação. */
export async function requireAdmin(slug: string, permission: Permission) {
  const { store, user } = await requireSession(slug)
  if (!can(user, permission)) redirect(homeFor(user))
  return store
}

export async function requireMaster(slug: string) {
  const session = await requireSession(slug)
  if (session.user.role !== 'MASTER') redirect(homeFor(session.user))
  return session
}
