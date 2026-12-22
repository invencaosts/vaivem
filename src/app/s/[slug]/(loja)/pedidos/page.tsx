import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RecentOrders } from '@/components/store/recent-orders'
import { getCustomer, getCustomerOrders } from '@/server/customer'
import { getMenu, getStore } from '@/server/storefront'

export const metadata: Metadata = { title: 'Meus pedidos' }

export default async function OrdersPage({ params }: PageProps<'/s/[slug]/pedidos'>) {
  const store = await getStore((await params).slug)
  if (!store) notFound()
  const menu = await getMenu(store.id)
  const customer = await getCustomer(store.id)
  const history = customer && (await getCustomerOrders(customer.id))
  const names = Object.fromEntries(menu.flatMap((c) => c.products.map((p) => [p.id, p.name])))
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-32 md:px-6">
      <h1 className="mb-5 text-4xl font-extrabold tracking-tight">Meus pedidos</h1>
      {!customer && store.whatsappOnline && (
        <p className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-brand-50 p-5">
          Entre para ver os pedidos feitos em outros aparelhos.
          <Link href="/conta" className="flex h-12 items-center rounded-full bg-primary px-6 font-bold text-primary-foreground outline-offset-2 outline-ring focus-visible:outline-2">Entrar</Link>
        </p>
      )}
      <RecentOrders slug={store.slug} names={names} history={history} />
    </main>
  )
}
