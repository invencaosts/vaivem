import { asc, eq } from 'drizzle-orm'
import { UserManager } from '@/components/admin/user-manager'
import { getDb } from '@/db'
import { users } from '@/db/schema'
import { requireMaster } from '@/server/auth'

export default async function UsersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { store, user } = await requireMaster((await params).slug)
  const team = await getDb()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, permissions: users.permissions, active: users.active })
    .from(users)
    .where(eq(users.storeId, store.id))
    .orderBy(asc(users.name))
  return <UserManager team={team} me={user.id} />
}
