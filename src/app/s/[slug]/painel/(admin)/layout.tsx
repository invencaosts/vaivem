import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { and, count, eq } from 'drizzle-orm'
import { AdminNav } from '@/components/admin/nav'
import { ConfirmHost } from '@/components/admin/confirm-modal'
import { NewOrderAlert } from '@/components/admin/order-actions'
import { AutoRefresh } from '@/components/store/auto-refresh'
import { getDb } from '@/db'
import { orders } from '@/db/schema'
import { can } from '@/domain/access'
import { requireSession } from '@/server/auth'
import { isStoreOpen } from '@/server/storefront'

export const metadata: Metadata = { title: 'Painel', robots: { index: false } }

export default async function AdminLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { store, user } = await requireSession((await params).slug)
  const seesOrders = can(user, 'orders')
  const [state, [{ waiting }]] = await Promise.all([
    isStoreOpen(store),
    getDb().select({ waiting: count() }).from(orders).where(and(eq(orders.storeId, store.id), eq(orders.status, 'PENDING'))),
  ])
  return (
    <div className="flex flex-1 flex-col bg-surface lg:flex-row lg:items-start">
      <AutoRefresh seconds={10} />
      <ConfirmHost />
      {seesOrders && <NewOrderAlert latest={store.lastOrderNumber} />}
      <AdminNav store={{ name: store.name, logoUrl: store.logoUrl }} user={user} open={state.open} waiting={waiting} />
      <main className="w-full min-w-0 flex-1 px-4 pt-7 pb-28 md:px-8 lg:pb-12">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
    </div>
  )
}
