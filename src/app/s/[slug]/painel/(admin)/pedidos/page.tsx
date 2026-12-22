import { OrderBoard, type BoardOrder } from '@/components/admin/order-board'
import { optionsText } from '@/domain/options'
import { PageHeader } from '@/components/admin/page-header'
import { Toggle } from '@/components/admin/toggle'
import { googleMapsRoute } from '@/domain/maps'
import { getOrderBoard } from '@/server/admin'
import { requireAdmin } from '@/server/auth'
import { setAcceptingOrders } from '../../actions'

function elapsed(since: Date, now: number) {
  const minutes = Math.max(0, Math.floor((now - since.getTime()) / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h${String(minutes % 60).padStart(2, '0')}` : `${Math.floor(hours / 24)} d`
}

export default async function OrdersPage({ params }: { params: Promise<{ slug: string }> }) {
  const store = await requireAdmin((await params).slug, 'orders')
  const { open, finished, couriers, available, readAt } = await getOrderBoard(store)
  const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: store.timeZone })
  const orders = [...open, ...finished.map((order) => ({ ...order, items: [] }))].map(
    (order): BoardOrder => ({
      id: order.id,
      number: order.number,
      status: order.status,
      fulfillment: order.fulfillmentType,
      customerName: order.customerName,
      whatsapp: `https://wa.me/55${order.customerPhone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}`,
      time: time.format(order.createdAt),
      elapsed: elapsed(order.createdAt, readAt),
      address: order.address
        ? [`${order.address.street}, ${order.address.number}`, order.address.complement, order.address.district, order.address.reference].filter(Boolean).join(', ')
        : null,
      routeUrl: order.address && googleMapsRoute(order.address),
      courier: (order.courierId && couriers.get(order.courierId)) || null,
      notes: order.notes,
      payment: order.paymentMethod,
      changeForCents: order.changeForCents,
      totalCents: order.totalCents,
      items: order.items.map((item) => ({ id: item.id, name: item.productName, quantity: item.quantity, options: optionsText(item.options), notes: item.notes })),
    })
  )
  return (
    <>
      <PageHeader title="Pedidos" description={open.length === 0 ? 'Nenhum pedido em andamento' : `${open.length} em andamento. Arraste para mudar de etapa.`}>
        <div className="rounded-full bg-white px-5 py-0.5">
          <Toggle checked={store.acceptingOrders} label="Recebendo pedidos" showLabel action={setAcceptingOrders} />
        </div>
      </PageHeader>
      <OrderBoard orders={orders} couriers={available} timeZone={store.timeZone} />
    </>
  )
}
