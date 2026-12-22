'use client'

import { useEffect, useState } from 'react'
import { MapPin, MessageCircle, Motorbike, Navigation, Store } from 'lucide-react'
import { loadOrderDetails } from '@/app/s/[slug]/painel/actions'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatBrazilianPhoneInput, formatCepInput } from '@/domain/input'
import { googleMapsRoute } from '@/domain/maps'
import { formatBRL } from '@/domain/money'
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '@/domain/order'
import type { OrderDetails } from '@/server/admin'

const time = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone }).format(date)
const link = 'inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-50 px-4 font-bold text-brand-950 hover:bg-brand-100'

/** Janela com tudo do pedido. Busca ao abrir, então mostra sempre o estado mais novo. */
export function OrderDetailsDialog({ id, status, timeZone, onClose }: { id: string | null; status?: string; timeZone: string; onClose: () => void }) {
  const [loaded, setLoaded] = useState<{ id: string; details: OrderDetails | null; error?: string } | null>(null)
  useEffect(() => {
    if (!id) return
    let stale = false
    loadOrderDetails(id)
      .catch(() => ({ ok: false as const, error: 'Sem conexão. Feche e abra de novo.' }))
      .then((result) => {
        if (!stale) setLoaded(result.ok ? { id, details: result.details } : { id, details: null, error: result.error })
      })
    return () => {
      stale = true
    }
  }, [id, status])
  const current = loaded?.id === id ? loaded : null
  const d = current?.details
  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto rounded-[28px] p-0 text-base sm:max-w-3xl">
        <header className="bg-brand-950 p-6 pr-14 text-white [&~button]:text-white">
          <DialogTitle className="text-4xl font-extrabold">{d ? `Pedido #${d.order.number}` : 'Pedido'}</DialogTitle>
          <DialogDescription className="mt-1 text-base text-brand-100">
            {d ? `${ORDER_STATUS_LABELS[d.order.status]}, feito em ${time(d.order.createdAt, timeZone)}` : 'Detalhes do pedido'}
          </DialogDescription>
        </header>
        {!d && <p role="status" className="p-10 text-center text-muted-foreground">{current?.error ?? 'Carregando…'}</p>}
        {d && <Body details={d} timeZone={timeZone} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({ details: { order, items, history, customer, courier }, timeZone }: { details: OrderDetails; timeZone: string }) {
  const { address } = order
  return (
    <div className="grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2">
      <section className="sm:col-span-2">
        <h3 className="mb-2 text-xl font-extrabold">Itens</h3>
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-4 py-3">
              <span className="flex min-w-0 gap-3">
                <strong className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-950 text-white">{item.quantity}</strong>
                <span className="min-w-0">
                  <span className="font-bold">{item.productName}</span>
                  <span className="block text-sm text-muted-foreground">{formatBRL(item.unitPriceCents)} cada</span>
                  {item.options.map((o) => (
                    <span key={o.id} className="block">{o.group}: <strong>{o.name}</strong>{o.priceCents > 0 && ` (+ ${formatBRL(o.priceCents)})`}</span>
                  ))}
                  {item.notes && <strong className="mt-1 block break-words text-brand-strong">{item.notes}</strong>}
                </span>
              </span>
              <strong className="whitespace-nowrap">{formatBRL(item.totalCents)}</strong>
            </li>
          ))}
        </ul>
        {order.notes && <p className="mt-2 rounded-2xl bg-brand-50 p-4 break-words"><strong>Recado:</strong> {order.notes}</p>}
      </section>

      <section>
        <h3 className="mb-2 text-xl font-extrabold">Cliente</h3>
        <p className="font-bold">{order.customerName}</p>
        <p>{formatBrazilianPhoneInput(order.customerPhone)}{order.customerId && ', número confirmado'}</p>
        <p className="mt-1 text-muted-foreground">
          {customer.orders === 1 ? 'Primeiro pedido nesta loja' : `${customer.orders} pedidos, ${formatBRL(customer.spentCents)} já entregues`}
        </p>
        <a href={`https://wa.me/55${order.customerPhone}`} target="_blank" rel="noreferrer" className={`${link} mt-3`}><MessageCircle aria-hidden className="size-5" /> WhatsApp</a>
      </section>

      <section>
        <h3 className="mb-2 text-xl font-extrabold">{address ? 'Entrega' : 'Retirada'}</h3>
        {address ? (
          <>
            <p className="flex gap-2">
              <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />
              <span className="min-w-0 break-words">
                <strong>{address.street}, {address.number}</strong>
                <span className="block">{address.district}, {address.city} - {address.state}</span>
                <span className="block">CEP {formatCepInput(address.zipCode)}</span>
                {address.complement && <span className="block">{address.complement}</span>}
                {address.reference && <span className="block">Referência: {address.reference}</span>}
              </span>
            </p>
            {courier && <p className="mt-2 flex gap-2 font-semibold"><Motorbike aria-hidden className="size-5" /> Com {courier}</p>}
            <a href={googleMapsRoute(address)} target="_blank" rel="noreferrer" className={`${link} mt-3`}><Navigation aria-hidden className="size-5" /> Abrir rota</a>
          </>
        ) : (
          <p className="flex gap-2"><Store aria-hidden className="size-5" /> Cliente busca na loja</p>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-xl font-extrabold">Pagamento</h3>
        <dl className="space-y-1 [&>div]:flex [&>div]:justify-between [&>div]:gap-4">
          <div><dt>Itens</dt><dd>{formatBRL(order.subtotalCents)}</dd></div>
          {order.discountCents > 0 && <div><dt>Promoção</dt><dd>-{formatBRL(order.discountCents)}</dd></div>}
          {address && <div><dt>Entrega{order.regionName && `, ${order.regionName}`}</dt><dd>{order.deliveryFeeCents === 0 ? 'Grátis' : formatBRL(order.deliveryFeeCents)}</dd></div>}
          <div className="border-t pt-2 text-xl font-extrabold"><dt>Total</dt><dd>{formatBRL(order.totalCents)}</dd></div>
          <div><dt>Forma</dt><dd className="font-bold">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</dd></div>
          {order.changeForCents !== null && (
            <div><dt>Troco para {formatBRL(order.changeForCents)}</dt><dd className="font-bold">levar {formatBRL(order.changeForCents - order.totalCents)}</dd></div>
          )}
        </dl>
      </section>

      <section>
        <h3 className="mb-2 text-xl font-extrabold">Histórico</h3>
        <ol className="space-y-2">
          {history.map((step) => (
            <li key={step.id} className="flex justify-between gap-4">
              <span>{ORDER_STATUS_LABELS[step.to]}</span>
              <time className="whitespace-nowrap text-muted-foreground" dateTime={step.at.toISOString()}>{time(step.at, timeZone)}</time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
