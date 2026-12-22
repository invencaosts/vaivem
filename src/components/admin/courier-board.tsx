'use client'

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { Check, ChevronDown, MessageCircle, Motorbike, Navigation, PackageCheck, Route } from 'lucide-react'
import { toast } from 'sonner'
import { completeDelivery, planMyRoute, takeDeliveries } from '@/app/s/[slug]/painel/actions'
import type { Address } from '@/domain/checkout'
import { googleMapsRoute, googleMapsTrip, TRIP_STOPS, wazeRoute } from '@/domain/maps'
import { formatBRL } from '@/domain/money'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/domain/order'
import { cn } from '@/lib/utils'
import { ActionButton } from './confirm-action'
import { confirmModal } from './confirm-modal'
import { orderNumbers } from './courier-picker'
import { RouteMap } from './route-map'
import { buttonClass } from './styles'

export interface CourierOrder {
  id: string
  number: number
  customerName: string
  phone: string
  address: Address
  items: string
  notes: string | null
  payment: PaymentMethod
  totalCents: number
  changeForCents: number | null
  /** Milissegundos; null quando a loja não informa prazo. */
  deadline: number | null
  eta: number | null
  position: number | null
  location: { latitude: number; longitude: number; exact: boolean } | null
}
export interface DeliveredOrder { id: string; number: number; customerName: string; street: string; payment: PaymentMethod; totalCents: number; at: string }
interface Props { ready: CourierOrder[]; mine: CourierOrder[]; delivered: DeliveredOrder[]; now: number; timeZone: string }

const minutes = (ms: number) => Math.round(ms / 60_000)
const duration = (value: number) => (value < 60 ? `${value} min` : `${Math.floor(value / 60)}h${value % 60 ? String(value % 60).padStart(2, '0') : ''}`)
const secondary = 'flex h-12 items-center justify-center gap-2 rounded-full px-3 font-bold outline-offset-2 outline-ring focus-visible:outline-2'

function Deadline({ deadline, now, dark }: { deadline: number | null; now: number; dark?: boolean }) {
  if (deadline === null) return null
  const left = minutes(deadline - now)
  return (
    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap', left < 0 ? 'bg-red-700 text-white' : left <= 10 ? 'bg-amber-300 text-amber-950' : dark ? 'bg-white/15' : 'bg-brand-50 text-brand-950')}>
      {left < 0 ? `Atrasado ${duration(-left)}` : `Faltam ${duration(left)}`}
    </span>
  )
}

/** Quadro do entregador. No celular, cada etapa ocupa a tela e troca deslizando; no computador, ficam lado a lado. */
export function CourierBoard({ ready, mine, delivered, now, timeZone }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState(mine.length > 0 ? 1 : 0)
  const [selected, setSelected] = useState<string[]>([])
  const [plan, setPlan] = useState<{ ids: string; line: [number, number][]; origin: [number, number] | null } | null>(null)
  const [planning, startPlan] = useTransition()
  const [leaving, setLeaving] = useState(false)
  const clock = useMemo(() => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone }), [timeZone])
  const chosen = ready.filter((o) => selected.includes(o.id))

  const slideTo = (index: number, behavior: ScrollBehavior = 'smooth') => {
    const element = track.current
    element?.scrollTo({ left: index * element.clientWidth, behavior })
  }
  const first = useRef(tab)
  useEffect(() => slideTo(first.current, 'instant'), [])

  const makeRoute = () =>
    startPlan(async () => {
      const position = await currentPosition()
      const result = await planMyRoute(position).catch(() => ({ ok: false as const, error: 'Sem conexão. Tente de novo.' }))
      if (!result.ok) return void toast.error(result.error)
      setPlan({ ids: result.ids.join(), line: result.line, origin: position && [position.latitude, position.longitude] })
      const kilometres = (result.metres / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
      toast.success(`Rota pronta: ${result.ids.length === 1 ? '1 parada' : `${result.ids.length} paradas`}, ${kilometres} km`, {
        description: [
          !position && 'Sem sua localização, não contei o caminho até a primeira parada.',
          result.missing.length > 0 && `Não achei no mapa: ${result.missing.map((n) => `#${n}`).join(', ')}. Ficou para o fim.`,
          result.estimated && 'Tempo estimado pela distância; o serviço de ruas não respondeu.',
        ].filter(Boolean).join(' ') || undefined,
      })
    })
  const leave = async () => {
    const ids = chosen.map((o) => o.id)
    setLeaving(true)
    try {
      let result = await takeDeliveries(ids)
      if (!result.ok && result.busy) {
        const yes = await confirmModal({
          title: 'Você já está na rua',
          description: `Está com ${orderNumbers(result.busy)}. Quer mesmo adicionar ${chosen.length === 1 ? `o pedido #${chosen[0].number}` : `mais ${chosen.length} pedidos`}? A rota será refeita.`,
          confirm: 'Sim, adicionar',
        })
        if (!yes) return
        ids.forEach((id) => known.current.add(id))
        result = await takeDeliveries(ids, true)
      }
      if (!result.ok) return void toast.error(result.error)
      ids.forEach((id) => known.current.add(id))
      if (result.message) toast.success(result.message)
      setSelected([])
      slideTo(1)
      makeRoute()
    } catch {
      toast.error('Sem conexão. Tente de novo.')
    } finally {
      setLeaving(false)
    }
  }

  // Avisa quando a loja põe um pedido no nome da pessoa com a tela aberta.
  const known = useRef(new Set(mine.map((o) => o.id)))
  useEffect(() => {
    const added = mine.filter((o) => !known.current.has(o.id))
    known.current = new Set([...known.current, ...mine.map((o) => o.id)])
    if (added.length > 0 && !leaving) {
      toast.info(`A loja passou para você: ${added.map((o) => `#${o.number}`).join(', ')}`, { description: 'Toque em Melhor rota para encaixar.' })
    }
  }, [mine, leaving])

  const columns = [
    { title: 'Para levar', count: ready.length },
    { title: 'Na rua', count: mine.length },
    { title: 'Entregues', count: delivered.length },
  ]
  const [next, ...rest] = mine
  const outside = mine.filter((o) => o.position === null)
  const planned = mine.length > 0 && outside.length < mine.length
  const last = mine.at(-1)
  const stops = useMemo(
    () => mine.flatMap((o, index) => (o.location ? [{ label: index + 1, latitude: o.location.latitude, longitude: o.location.longitude }] : [])),
    [mine]
  )
  const currentPlan = plan?.ids === mine.map((o) => o.id).join() ? plan : null
  const cash = delivered.filter((o) => o.payment === 'CASH').reduce((sum, o) => sum + o.totalCents, 0)

  return (
    <>
      <h1 className="mb-4 text-4xl font-extrabold tracking-tight max-lg:sr-only md:text-5xl">Entregas</h1>
      <div role="group" aria-label="Etapas" className="sticky top-16 z-20 -mx-4 -mt-7 grid grid-cols-3 gap-1 bg-surface px-4 py-3 md:-mx-8 md:px-8 lg:hidden">
        {columns.map(({ title, count }, index) => (
          <button
            key={title} type="button" aria-pressed={tab === index} onClick={() => slideTo(index)}
            className={cn('flex h-12 items-center justify-center gap-1.5 rounded-full text-[15px] font-bold whitespace-nowrap outline-ring transition-colors focus-visible:outline-2', tab === index ? 'bg-brand-950 text-white' : 'bg-white')}
          >
            {title} <span className={cn('grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-sm', tab === index ? 'bg-primary text-primary-foreground' : 'bg-brand-50 text-brand-950')}>{count}</span>
          </button>
        ))}
      </div>

      <div
        ref={track}
        onScroll={({ currentTarget: { scrollLeft, clientWidth } }) => {
          const index = Math.round(scrollLeft / Math.max(1, clientWidth))
          if (index === tab) return
          setTab(index)
          // As etapas têm alturas diferentes: sem subir, uma lista curta ficaria fora da tela.
          window.scrollTo({ top: 0, behavior: 'instant' })
        }}
        className="-mx-4 flex snap-x snap-mandatory items-start overflow-x-auto scrollbar-none md:-mx-8 lg:mx-0 lg:grid lg:snap-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5 lg:overflow-visible"
      >
        <Column title={columns[0].title} count={ready.length} empty="Nenhum pedido pronto. A tela atualiza sozinha.">
          {ready.length > 1 && (
            <button type="button" onClick={() => setSelected(chosen.length === ready.length ? [] : ready.map((o) => o.id))} className="h-11 rounded-full px-2 font-bold text-brand-strong outline-ring focus-visible:outline-2">
              {chosen.length === ready.length ? 'Desmarcar todos' : 'Marcar todos'}
            </button>
          )}
          <ul className="space-y-2">
            {ready.map((order) => (
              <Row
                key={order.id} order={order} now={now} on={selected.includes(order.id)}
                lead={
                  <input
                    type="checkbox" aria-label={`Levar pedido ${order.number}`} checked={selected.includes(order.id)} className="size-7 shrink-0 rounded-lg"
                    onChange={(e) => setSelected((all) => (e.target.checked ? [...all, order.id] : all.filter((x) => x !== order.id)))}
                  />
                }
              />
            ))}
          </ul>
          {chosen.length > 0 && (
            <button type="button" disabled={leaving} onClick={leave} className={cn(buttonClass, 'sticky bottom-20 z-10 mt-3 h-14 w-full gap-2 text-lg shadow-xl shadow-black/20 lg:bottom-4')}>
              <Motorbike aria-hidden className="size-6" /> {leaving ? 'Saindo…' : `Sair com ${chosen.length} ${chosen.length === 1 ? 'pedido' : 'pedidos'}`}
            </button>
          )}
        </Column>

        <Column title={columns[1].title} count={mine.length} empty="Você não está com nenhuma entrega. Marque os pedidos em “Para levar”.">
          {next && (
            <>
              <section aria-label="Rota" className="rounded-[28px] bg-white p-3">
                <div className="flex items-center justify-between gap-3 px-2 py-3">
                  <p className="leading-tight">
                    {planning ? <strong>Montando a melhor rota…</strong>
                      : !planned ? <strong>{mine.length === 1 ? '1 entrega na rua' : `${mine.length} entregas na rua`}</strong>
                      : outside.length > 0 ? <strong>{outside.map((o) => `#${o.number}`).join(', ')} fora da rota</strong>
                      : <><strong>{mine.length === 1 ? '1 parada' : `${mine.length} paradas`}</strong>{last?.eta && <span className="block text-muted-foreground">Termina às {clock.format(last.eta)}</span>}</>}
                  </p>
                  <button type="button" disabled={planning} onClick={makeRoute} className={cn('flex h-12 shrink-0 items-center gap-2 rounded-full px-5 font-bold outline-offset-2 outline-ring focus-visible:outline-2 disabled:opacity-60', planned && outside.length === 0 ? 'bg-brand-50 text-brand-950' : 'bg-primary text-primary-foreground')}>
                    <Route aria-hidden className={cn('size-5', planning && 'animate-pulse')} /> {planned ? 'Refazer' : 'Melhor rota'}
                  </button>
                </div>
                {mine.length > 1 && (
                  <a href={googleMapsTrip(mine.map((o) => o.address))} target="_blank" rel="noreferrer" className={cn(secondary, 'bg-brand-950 text-white')}>
                    <Navigation aria-hidden className="size-5" /> {mine.length > TRIP_STOPS ? `Abrir as próximas ${TRIP_STOPS} no Maps` : `Abrir as ${mine.length} no Maps`}
                  </a>
                )}
              </section>
              <NextStop order={next} now={now} clock={clock} />
              <ol start={2} className="space-y-2">
                {rest.map((order, index) => (
                  <Row
                    key={order.id} order={order} now={now} clock={clock}
                    lead={<span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-950 font-extrabold text-white">{index + 2}</span>}
                    action={<Finish order={order} className={cn(buttonClass, 'w-full')} />}
                  />
                ))}
              </ol>
              {stops.length > 0 && <RouteMap stops={stops} origin={currentPlan?.origin ?? null} line={currentPlan?.line ?? []} />}
            </>
          )}
        </Column>

        <Column title={columns[2].title} count={delivered.length} empty="Suas entregas de hoje aparecem aqui.">
          {delivered.length > 0 && (
            <>
              <dl className="flex items-baseline justify-between gap-3 rounded-[28px] bg-brand-950 p-5 text-white">
                <dt>Dinheiro para acertar</dt>
                <dd className="font-heading text-3xl font-extrabold">{formatBRL(cash)}</dd>
              </dl>
              <ul className="divide-y rounded-[28px] bg-white px-5">
                {delivered.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 py-3">
                    <Check aria-hidden className="size-5 shrink-0 text-brand-strong" />
                    <span className="min-w-0 flex-1 leading-tight"><strong className="line-clamp-2">{o.street}</strong><span className="text-sm text-muted-foreground">#{o.number}, {o.customerName}, {o.at}</span></span>
                    <span className="text-right leading-tight"><strong className="block whitespace-nowrap">{formatBRL(o.totalCents)}</strong><span className="text-sm text-muted-foreground">{PAYMENT_METHOD_LABELS[o.payment]}</span></span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Column>
      </div>
    </>
  )
}

function Column({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="w-full shrink-0 snap-center space-y-3 px-4 md:px-8 lg:min-h-[60vh] lg:rounded-[32px] lg:bg-brand-100 lg:p-4">
      <h2 className="hidden items-center justify-between px-2 text-xl font-extrabold text-brand-950 lg:flex">{title} <span>{count}</span></h2>
      {count === 0 && <p className="rounded-[28px] bg-white p-6 text-center text-muted-foreground">{empty}</p>}
      {children}
    </section>
  )
}

/** Cartão baixo: endereço, valor e prazo. O resto abre ao tocar. */
function Row({ order: o, now, clock, lead, action, on }: { order: CourierOrder; now: number; clock?: Intl.DateTimeFormat; lead: ReactNode; action?: ReactNode; on?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <li className={cn('rounded-3xl bg-white ring-2 ring-inset', on ? 'ring-brand-strong' : 'ring-transparent')}>
      <div className="flex items-center gap-3 py-2 pl-3">
        {lead}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-2xl pr-3 text-left outline-ring focus-visible:outline-2">
          <span className="min-w-0 flex-1 leading-tight">
            <strong className="line-clamp-2 text-[17px]">{o.address.street}, {o.address.number}</strong>
            <span className="mt-1 flex items-center gap-x-2.5 text-sm text-muted-foreground">
              <Deadline deadline={o.deadline} now={now} />
              <span className="whitespace-nowrap">{o.eta && clock ? `chega ${clock.format(o.eta)}` : formatBRL(o.totalCents)}</span>
              <span className="truncate">{o.address.district}</span>
            </span>
          </span>
          <ChevronDown aria-hidden className={cn('size-5 shrink-0 transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t p-4">
          <Details order={o} />
          <Navigate order={o} className="bg-brand-50 text-brand-950" />
          {action}
        </div>
      )}
    </li>
  )
}

function NextStop({ order: o, now, clock }: { order: CourierOrder; now: number; clock: Intl.DateTimeFormat }) {
  const late = o.eta && o.deadline ? minutes(o.eta - o.deadline) : 0
  return (
    <article aria-label="Próxima parada" className="rounded-[28px] bg-brand-950 p-4 text-white">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-extrabold text-primary-foreground">1</span>
        <strong className="flex-1">Próxima parada{o.eta && <span className="block text-sm font-normal text-brand-100">chega {clock.format(o.eta)}{late > 0 && `, ${duration(late)} depois do prazo`}</span>}</strong>
        <Deadline deadline={o.deadline} now={now} dark />
      </div>
      <h3 className="mt-3 text-2xl leading-tight font-extrabold break-words">{o.address.street}, {o.address.number}</h3>
      <div className="mt-1 mb-4 space-y-2 text-brand-100 [&_strong]:text-white"><Details order={o} /></div>
      <Navigate order={o} className="bg-white/12 text-white hover:bg-white/20" />
      <Finish order={o} className={cn(buttonClass, 'mt-2 h-14 w-full text-lg')} />
    </article>
  )
}

function Details({ order: o }: { order: CourierOrder }) {
  const { address } = o
  return (
    <>
      <p className="break-words">{[address.complement, address.district, `${address.city} - ${address.state}`].filter(Boolean).join(', ')}{address.reference && <span className="block">Referência: {address.reference}</span>}</p>
      <p><strong>#{o.number} {o.customerName}</strong><span className="block text-sm">{o.items}</span></p>
      {o.notes && <p><strong>Recado: {o.notes}</strong></p>}
      <p className="flex items-baseline justify-between gap-3">
        <span>{PAYMENT_METHOD_LABELS[o.payment]}{o.changeForCents !== null && <span className="block text-sm">Levar {formatBRL(o.changeForCents - o.totalCents)} de troco</span>}</span>
        <strong className="text-xl">{formatBRL(o.totalCents)}</strong>
      </p>
      {o.location && !o.location.exact && o.position !== null && <p className="text-sm">Posição aproximada na rota. Confira o número no Maps.</p>}
    </>
  )
}

function Navigate({ order: o, className }: { order: CourierOrder; className: string }) {
  return (
    <div className="grid grid-cols-[1fr_1fr_3rem] gap-2">
      <a href={googleMapsRoute(o.address)} target="_blank" rel="noreferrer" className={cn(secondary, className)}><Navigation aria-hidden className="size-5" /> Maps</a>
      <a href={wazeRoute(o.address)} target="_blank" rel="noreferrer" className={cn(secondary, className)}><Navigation aria-hidden className="size-5" /> Waze</a>
      <a href={`https://wa.me/55${o.phone}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${o.customerName}`} className={cn(secondary, 'px-0', className)}><MessageCircle aria-hidden className="size-5" /></a>
    </div>
  )
}

function Finish({ order: o, className }: { order: CourierOrder; className: string }) {
  return (
    <ActionButton
      action={completeDelivery.bind(null, o.id)}
      confirm={{ title: `Pedido #${o.number} entregue?`, description: `Confirme só depois de entregar para ${o.customerName}. Não dá para desfazer.`, confirm: 'Sim, entreguei' }}
      className={className}
    >
      <PackageCheck aria-hidden className="mr-2 size-6" /> Entreguei
    </ActionButton>
  )
}

/** Onde o entregador está. Sem permissão ou sem sinal, a rota sai sem o primeiro trecho. */
function currentPosition(): Promise<{ latitude: number; longitude: number } | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 }
    )
  })
}
