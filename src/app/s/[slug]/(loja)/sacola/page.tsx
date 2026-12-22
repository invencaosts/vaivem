import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Checkout } from '@/components/store/checkout'
import { getCustomer } from '@/server/customer'
import { getMenu, getRegions, getStore, isStoreOpen } from '@/server/storefront'

export const metadata: Metadata = { title: 'Sacola' }

export default async function CartPage({ params }: PageProps<'/s/[slug]/sacola'>) {
  const store = await getStore((await params).slug)
  if (!store) notFound()
  const customer = await getCustomer(store.id)
  const [menu, regions, state] = await Promise.all([
    getMenu(store.id),
    getRegions(store.id),
    isStoreOpen(store),
  ])
  return (
    <Checkout
      products={menu.flatMap((c) => c.products)}
      regions={regions}
      open={state.open}
      canLogin={store.whatsappOnline}
      customer={customer && { phone: customer.phone, name: customer.name, address: customer.address }}
      store={{
        slug: store.slug,
        prepTime: store.prepTime,
        addressLine: store.addressLine,
        minimumOrderCents: store.minimumOrderCents,
        deliveryFeeCents: store.deliveryFeeCents,
        freeDeliveryFromCents: store.freeDeliveryFromCents,
        fulfillmentTypes: store.fulfillmentTypes,
        paymentMethods: store.paymentMethods,
      }}
    />
  )
}
