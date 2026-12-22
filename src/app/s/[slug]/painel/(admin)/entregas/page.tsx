import { CourierBoard, type CourierOrder } from '@/components/admin/courier-board'
import { getDb } from '@/db'
import { optionsText } from '@/domain/options'
import { promisedMinutes } from '@/domain/route'
import { requireAdmin, requireSession } from '@/server/auth'
import { getCourierBoard } from '@/server/deliveries'

export default async function DeliveriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const store = await requireAdmin(slug, 'deliveries')
  const { user } = await requireSession(slug)
  const { open, delivered, readAt } = await getCourierBoard(getDb(), store, user.id)
  const promised = promisedMinutes(store.prepTime)
  const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: store.timeZone })
  const orders = open.flatMap((d): (CourierOrder & { mine: boolean })[] =>
    d.address
      ? [{
          id: d.id, number: d.number, mine: d.mine, customerName: d.customerName, phone: d.customerPhone, address: d.address,
          items: d.items.map((i) => `${i.quantity}x ${i.productName}${i.options.length ? ` (${optionsText(i.options)})` : ''}`).join(', '),
          notes: d.notes, payment: d.paymentMethod, totalCents: d.totalCents, changeForCents: d.changeForCents,
          deadline: promised && d.createdAt.getTime() + promised * 60_000,
          eta: d.routeEta?.getTime() ?? null, position: d.routePosition, location: d.location,
        }]
      : []
  )
  return (
    <CourierBoard
      ready={orders.filter((o) => !o.mine)}
      mine={orders.filter((o) => o.mine)}
      delivered={delivered.map((d) => ({
        id: d.id, number: d.number, customerName: d.customerName, payment: d.paymentMethod, totalCents: d.totalCents,
        street: d.address ? `${d.address.street}, ${d.address.number}` : '', at: clock.format(d.deliveredAt),
      }))}
      now={readAt}
      timeZone={store.timeZone}
    />
  )
}
