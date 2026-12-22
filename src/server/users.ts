import { and, eq, ne } from 'drizzle-orm'
import type { Db, Tx } from '../db/client'
import { sessions, users } from '../db/schema'
import type { Permission, Role } from '../domain/access'
import { DomainError } from '../domain/errors'
import { hashPassword } from './password'

export interface UserInput {
  name: string
  email: string
  role: Role
  permissions: Permission[]
  active: boolean
  /** null mantém a senha atual. */
  password: string | null
}

/** Trava a equipe toda: duas mudanças ao mesmo tempo não podem deixar a loja sem master. */
const lockTeam = (tx: Tx, storeId: string) =>
  tx.select().from(users).where(eq(users.storeId, storeId)).orderBy(users.id).for('update')

export async function saveUser(db: Db, storeId: string, actorId: string, id: string | null, input: UserInput) {
  if (!id && !input.password) throw new DomainError('SENHA', 'Crie uma senha para o primeiro acesso.')
  if (input.role !== 'MASTER' && input.permissions.length === 0) {
    throw new DomainError('ACESSO', 'Marque ao menos uma área que a pessoa pode acessar.')
  }
  const passwordHash = input.password ? await hashPassword(input.password) : null
  await db.transaction(async (tx) => {
    const team = await lockTeam(tx, storeId)
    if (id && !team.some((u) => u.id === id)) throw new DomainError('USUARIO', 'Usuário não encontrado.')
    if (team.some((u) => u.id !== id && u.email === input.email)) {
      throw new DomainError('USUARIO', 'Já existe um usuário com esse e-mail.')
    }
    if (id === actorId && (!input.active || input.role !== 'MASTER')) {
      throw new DomainError('USUARIO', 'Você não pode tirar o próprio acesso de master.')
    }
    const values = {
      name: input.name,
      email: input.email,
      role: input.role,
      permissions: input.role === 'MASTER' ? [] : input.permissions,
      active: input.active,
      ...(passwordHash && { passwordHash, failedLogins: 0, lockedUntil: null }),
    }
    if (id) await tx.update(users).set(values).where(eq(users.id, id))
    else await tx.insert(users).values({ ...values, passwordHash: passwordHash!, storeId })
    // Senha nova ou acesso cortado derruba quem estava conectado.
    if (id && id !== actorId && (passwordHash || !input.active)) {
      await tx.delete(sessions).where(eq(sessions.userId, id))
    }
  })
}

export async function deleteUser(db: Db, storeId: string, actorId: string, id: string) {
  if (id === actorId) throw new DomainError('USUARIO', 'Você não pode excluir o próprio usuário.')
  await db.transaction(async (tx) => {
    await lockTeam(tx, storeId)
    const removed = await tx
      .delete(users)
      .where(and(eq(users.id, id), eq(users.storeId, storeId), ne(users.id, actorId)))
      .returning({ id: users.id })
    if (removed.length === 0) throw new DomainError('USUARIO', 'Usuário não encontrado.')
  })
}
