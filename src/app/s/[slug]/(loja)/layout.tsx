import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { BottomNav } from '@/components/store/bottom-nav'
import { getMenu, getStore } from '@/server/storefront'

export default async function PublicLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ slug: string }>
}) {
  const store = await getStore((await params).slug)
  if (!store) notFound()
  const menu = await getMenu(store.id)
  const products = menu.flatMap((c) => c.products)
  return (
    <>
      {children}
      <BottomNav
        slug={store.slug}
        prices={Object.fromEntries(products.map((p) => [p.id, p.priceCents]))}
        options={Object.fromEntries(products.flatMap((p) => p.groups).flatMap((g) => g.options).map((o) => [o.id, o.priceCents]))}
        minimumCents={store.minimumOrderCents}
        freeFromCents={store.fulfillmentTypes.includes('DELIVERY') ? store.freeDeliveryFromCents : null}
      />
    </>
  )
}
