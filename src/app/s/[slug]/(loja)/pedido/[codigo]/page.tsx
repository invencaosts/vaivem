import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Check, ChefHat, CircleX, House, MapPin, MessageCircle, Motorbike, PackageCheck, Send, Store, type LucideIcon } from 'lucide-react'
import { StoreLogo } from '@/components/store-logo'
import { AutoRefresh } from '@/components/store/auto-refresh'
import { SaveAccount } from '@/components/store/save-account'
import { ProductImage } from '@/components/store/product-image'
import { formatBRL } from '@/domain/money'
import { optionsText } from '@/domain/options'
import { PAYMENT_METHOD_LABELS, type OrderStatus } from '@/domain/order'
import { cn } from '@/lib/utils'
import { getCustomer } from '@/server/customer'
import { getOrderByCode, getStore } from '@/server/storefront'

export const metadata: Metadata = { title: 'Acompanhar pedido', robots: { index: false } }

const VIEWS: Record<OrderStatus, { icon: LucideIcon; title: string; text: string }> = {
  PENDING: { icon: Send, title: 'Pedido enviado!', text: 'A loja já foi avisada e vai confirmar em instantes. Pode deixar esta tela aberta: ela atualiza sozinha.' },
  CONFIRMED: { icon: Check, title: 'Pedido confirmado', text: 'A loja aceitou e já vai começar a preparar.' },
  PREPARING: { icon: ChefHat, title: 'Preparando seu pedido', text: 'Está sendo feito agora.' },
  READY: { icon: PackageCheck, title: 'Tudo pronto', text: 'Seu pedido está embalado.' },
  OUT_FOR_DELIVERY: { icon: Motorbike, title: 'Saiu para entrega', text: 'O entregador está a caminho. Fique de olho no portão.' },
  DELIVERED: { icon: House, title: 'Pedido entregue', text: 'Obrigado pela preferência. Até a próxima!' },
  CANCELLED: { icon: CircleX, title: 'Pedido cancelado', text: 'Este pedido não será entregue. Fale com a loja se tiver dúvida.' },
  REJECTED: { icon: CircleX, title: 'A loja não pôde aceitar', text: 'Nada foi cobrado. Fale com a loja ou faça um novo pedido.' },
}

export default async function OrderPage({ params }: PageProps<'/s/[slug]/pedido/[codigo]'>) {
  const { slug, codigo } = await params
  const store = await getStore(slug)
  const data = store && (await getOrderByCode(store.id, codigo))
  if (!store || !data) notFound()
  const { order, items, history } = data
  const customer = await getCustomer(store.id)
  const { status, address } = order
  const delivery = order.fulfillmentType === 'DELIVERY'
  const failed = status === 'CANCELLED' || status === 'REJECTED'
  const finished = failed || status === 'DELIVERED'
  const view = VIEWS[status]
  const Icon = view.icon
  const text = status === 'READY' ? (delivery ? 'Só falta o entregador sair com ele.' : 'Pode vir buscar na loja.') : view.text

  const steps: { label: string; statuses: OrderStatus[] }[] = [
    { label: 'Enviado', statuses: ['PENDING'] },
    { label: 'Confirmado', statuses: ['CONFIRMED'] },
    { label: 'Em preparo', statuses: ['PREPARING'] },
    delivery ? { label: 'A caminho', statuses: ['READY', 'OUT_FOR_DELIVERY'] } : { label: 'Pronto', statuses: ['READY'] },
    { label: delivery ? 'Entregue' : 'Retirado', statuses: ['DELIVERED'] },
  ]
  if (delivery) steps[3].label = status === 'READY' ? 'Pronto para sair' : 'A caminho'
  const current = steps.findIndex((step) => step.statuses.includes(status))
  const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: store.timeZone })
  const phone = store.phone?.replace(/\D/g, '')

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-32 md:px-6 md:pt-6">
      {!finished && <AutoRefresh seconds={15} />}
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="flex min-w-0 items-center gap-3 font-heading text-xl font-extrabold outline-offset-4 outline-ring focus-visible:outline-2">
          <StoreLogo name={store.name} src={store.logoUrl} /> <span className="truncate">{store.name}</span>
        </Link>
        <p className="text-right leading-tight"><strong className="block text-xl">#{order.number}</strong><span className="text-muted-foreground">às {clock.format(order.createdAt)}</span></p>
      </header>

      <div className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section className="overflow-hidden rounded-[36px] bg-brand-950 px-6 pt-10 pb-7 text-center text-white md:px-10 md:pt-14">
          <div className="relative mx-auto grid size-36 place-items-center md:size-44">
            {!finished && [0, 1].map((ring) => (
              <span
                key={ring}
                aria-hidden
                style={{ animationDelay: `${ring * 1.2}s` }}
                className="absolute inset-0 animate-[pulsar_2.4s_ease-out_infinite] rounded-full border-2 border-brand-on-dark motion-reduce:hidden"
              />
            ))}
            <span className={cn('relative grid size-28 place-items-center rounded-full md:size-32', failed ? 'bg-white/10' : 'bg-primary text-primary-foreground')}>
              <Icon aria-hidden strokeWidth={1.9} className="size-13 md:size-15" />
            </span>
          </div>
          <div role="status">
            <h1 className="mt-6 text-4xl leading-none font-extrabold tracking-tight text-balance md:text-5xl">{view.title}</h1>
            <p className="mx-auto mt-3 max-w-md text-lg text-pretty text-brand-100">{text}</p>
          </div>
          {!finished && store.prepTime && delivery && (
            <p className="mt-6 inline-flex rounded-full bg-white/10 px-5 py-2.5 font-semibold">Prazo da loja: {store.prepTime}</p>
          )}

          {!failed && (
            <ol className="mt-10 grid grid-cols-5 gap-1.5">
              {steps.map((step, index) => {
                const done = index < current || status === 'DELIVERED'
                const now = index === current && !finished
                const at = history.find((h) => step.statuses.includes(h.to))?.at
                return (
                  <li key={step.label} aria-current={now ? 'step' : undefined}>
                    <span className="block h-2 overflow-hidden rounded-full bg-white/15">
                      <span className={cn('block h-full rounded-full bg-brand-on-dark', done ? 'w-full' : now ? 'w-1/2 animate-pulse motion-reduce:animate-none' : 'w-0')} />
                    </span>
                    <span className={cn('mt-2.5 block text-xs leading-tight sm:text-sm', now ? 'font-extrabold' : done ? 'font-semibold' : 'text-brand-100/75')}>{step.label}</span>
                    {at && (done || now) && <time className="text-xs text-brand-100 sm:text-sm" dateTime={at.toISOString()}>{clock.format(at)}</time>}
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-[32px] bg-brand-50 p-6">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              {delivery ? <MapPin aria-hidden className="size-5" /> : <Store aria-hidden className="size-5" />}
              {delivery ? 'Entregar em' : 'Retirar em'}
            </h2>
            <p className="mt-2 break-words">
              {address ? (
                <><strong className="block">{address.street}, {address.number}</strong>{address.district}, {address.city} - {address.state}</>
              ) : (store.addressLine ?? store.name)}
            </p>
            {phone && (
              <a
                href={`https://wa.me/${phone.startsWith('55') && phone.length > 11 ? phone : `55${phone}`}?text=${encodeURIComponent(`Oi! É sobre o pedido #${order.number}.`)}`}
                target="_blank"
                rel="noreferrer"
                className="mt-4 flex h-12 items-center justify-center gap-2 rounded-full bg-white font-bold outline-ring focus-visible:outline-2"
              >
                <MessageCircle aria-hidden className="size-5" /> Falar com a loja
              </a>
            )}
          </section>

          <section className="rounded-[32px] border p-6">
            <h2 className="text-xl font-extrabold">Seu pedido</h2>
            <ul className="mt-3 space-y-3">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <ProductImage src={item.imageUrl} alt="" sizes="56px" className="size-14 shrink-0 rounded-2xl bg-brand-50" />
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{item.quantity}x {item.productName}</span>
                    {item.options.length > 0 && <span className="block text-sm text-muted-foreground">{optionsText(item.options)}</span>}
                    {item.notes && <span className="block text-sm break-words text-muted-foreground">{item.notes}</span>}
                  </span>
                  <span className="whitespace-nowrap">{formatBRL(item.totalCents)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-1 border-t pt-4 [&>div]:flex [&>div]:justify-between">
              {delivery && <div><dt>Entrega</dt><dd>{order.deliveryFeeCents === 0 ? 'Grátis' : formatBRL(order.deliveryFeeCents)}</dd></div>}
              <div className="text-2xl font-extrabold"><dt>Total</dt><dd>{formatBRL(order.totalCents)}</dd></div>
            </dl>
            {!failed && (
              <p className="mt-2 text-muted-foreground">
                {PAYMENT_METHOD_LABELS[order.paymentMethod]}, {delivery ? 'na entrega' : 'na retirada'}
                {order.changeForCents !== null && `. Troco para ${formatBRL(order.changeForCents)}`}
              </p>
            )}
          </section>
          {!customer && !failed && store.whatsappOnline && <SaveAccount slug={store.slug} code={order.trackingCode} />}
          {finished && <Link href="/" className="flex h-14 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground outline-offset-2 outline-ring focus-visible:outline-2">Fazer novo pedido</Link>}
        </div>
      </div>
    </main>
  )
}
