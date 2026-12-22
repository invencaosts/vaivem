'use client'

import { useOptimistic, useState, useTransition, type CSSProperties } from 'react'
import {
  DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core'
import { ArrowLeftRight, Motorbike, ChefHat, CircleCheck, Inbox, MapPin, MessageCircle, Navigation, PackageCheck, Store, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { moveOrder } from '@/app/s/[slug]/painel/actions'
import { formatBRL } from '@/domain/money'
import { forwardPath, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, type FulfillmentType, type OrderStatus, type PaymentMethod } from '@/domain/order'
import { cn } from '@/lib/utils'
import { confirmModal } from './confirm-modal'
import { CourierAvatar, CourierPicker, type AvailableCourier, type Courier } from './courier-picker'
import { OrderDetailsDialog } from './order-details'
import { OrderActions } from './order-actions'

export interface BoardOrder {
  id: string
  number: number
  status: OrderStatus
  fulfillment: FulfillmentType
  customerName: string
  whatsapp: string
  time: string
  elapsed: string
  address: string | null
  routeUrl: string | null
  courier: Courier | null
  notes: string | null
  payment: PaymentMethod
  changeForCents: number | null
  totalCents: number
  items: { id: string; name: string; quantity: number; options: string; notes: string | null }[]
}

/** `target` é a etapa que o pedido assume ao ser solto na coluna. */
const COLUMNS: { target: OrderStatus; title: string; empty: string; icon: LucideIcon; statuses: OrderStatus[] }[] = [
  { target: 'PENDING', title: 'Novos', empty: 'Pedidos novos chegam aqui, com aviso sonoro.', icon: Inbox, statuses: ['PENDING'] },
  { target: 'PREPARING', title: 'Em preparo', empty: 'Nada em preparo.', icon: ChefHat, statuses: ['CONFIRMED', 'PREPARING'] },
  { target: 'READY', title: 'Prontos', empty: 'Nada esperando saída.', icon: PackageCheck, statuses: ['READY'] },
  { target: 'OUT_FOR_DELIVERY', title: 'A caminho', empty: 'Nenhuma entrega na rua.', icon: Motorbike, statuses: ['OUT_FOR_DELIVERY'] },
  { target: 'DELIVERED', title: 'Finalizados', empty: 'Entregues e cancelados do dia ficam aqui.', icon: CircleCheck, statuses: ['DELIVERED', 'CANCELLED', 'REJECTED'] },
]
type Column = (typeof COLUMNS)[number]

const accepts = (column: Column, order: BoardOrder) =>
  !column.statuses.includes(order.status) && forwardPath(order.status, column.target, order.fulfillment) !== null

export function OrderBoard({ orders, couriers, timeZone }: { orders: BoardOrder[]; couriers: (AvailableCourier & { isCourier: boolean })[]; timeZone: string }) {
  const [list, setStatus] = useOptimistic(orders, (current, change: { id: string; to: OrderStatus }) =>
    current.map((o) => (o.id === change.id ? { ...o, status: change.to } : o))
  )
  const [, start] = useTransition()
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [assigning, setAssigning] = useState<BoardOrder | null>(null)
  const [only, setOnly] = useState<string | null>(null)
  const chips = couriers.filter((c) => c.isCourier || c.load.length > 0)
  // Quem sai da lista não pode deixar o quadro filtrado sem botão para voltar.
  const filter = chips.some((c) => c.id === only) ? only : null
  const shown = filter ? list.filter((o) => o.courier?.id === filter) : list
  const dragging = list.find((o) => o.id === draggingId) ?? null
  const sensors = useSensors(
    // Distância e espera mínimas: clicar nos botões e rolar a tela continuam normais.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } })
  )
  const move = (order: BoardOrder, to: OrderStatus) => {
    // Sair para entrega sempre tem dono: primeiro escolhe quem leva.
    if (to === 'OUT_FOR_DELIVERY') return setAssigning(order)
    start(async () => {
      setStatus({ id: order.id, to })
      try {
        const result = await moveOrder(order.id, to)
        if (!result.ok) toast.error(result.error)
      } catch {
        toast.error('Sem conexão. O pedido voltou para a etapa anterior.')
      }
    })
  }

  return (
    <DndContext
      id="kanban"
      sensors={sensors}
      collisionDetection={pointerWithin}
      // Rola só bem na borda e devagar, para a coluna de destino não fugir do cartão.
      autoScroll={{ threshold: { x: 0.07, y: 0.12 }, acceleration: 4 }}
      onDragStart={({ active }) => setDraggingId(String(active.id))}
      onDragCancel={() => setDraggingId(null)}
      onDragEnd={async ({ active, over }) => {
        setDraggingId(null)
        const order = list.find((o) => o.id === active.id)
        const column = COLUMNS.find((c) => c.target === over?.id)
        if (!order || !column || column.statuses.includes(order.status)) return
        if (!accepts(column, order)) {
          toast.error(
            column.target === 'OUT_FOR_DELIVERY' && order.status !== 'DELIVERED'
              ? 'Este pedido é para retirar na loja.'
              : 'O pedido só avança. Para desistir, use Recusar ou Cancelar.'
          )
          return
        }
        if (
          column.target === 'DELIVERED' &&
          !(await confirmModal({ title: `Pedido #${order.number} entregue?`, description: 'Ele vai para Finalizados. Não dá para desfazer.', confirm: 'Marcar entregue' }))
        ) return
        move(order, column.target)
      }}
    >
      {chips.length > 0 && (
        <div role="group" aria-label="Filtrar por entregador" className="-mx-4 flex h-14 gap-2 overflow-x-auto px-4 pb-3 scrollbar-none md:-mx-8 md:px-8">
          <button type="button" aria-pressed={!filter} onClick={() => setOnly(null)} className={chip(!filter)}>Todos</button>
          {chips.map((c) => (
            <button key={c.id} type="button" aria-pressed={filter === c.id} onClick={() => setOnly(filter === c.id ? null : c.id)} className={cn(chip(filter === c.id), 'pl-1.5')}>
              <CourierAvatar courier={c} /> {c.name}
              <span className={cn('font-normal', filter === c.id ? 'text-brand-100' : 'text-muted-foreground')}>{c.load.length > 0 ? `${c.load.length} na rua` : 'livre'}</span>
            </button>
          ))}
        </div>
      )}
      <div style={{ '--bar': chips.length > 0 ? '3.5rem' : '0rem' } as CSSProperties} className={cn('relative -mx-4 flex gap-3 select-none overflow-x-auto px-4 pb-3 md:-mx-8 md:px-8', !dragging && 'snap-x scroll-px-4 md:scroll-px-8')}>
        {COLUMNS.map((column) => (
          <BoardColumn
            key={column.target}
            column={column}
            orders={shown.filter((o) => column.statuses.includes(o.status))}
            dragging={dragging}
            onMove={move}
            onOpen={setOpenId}
            onAssign={setAssigning}
          />
        ))}
      </div>
      <OrderDetailsDialog id={openId} status={list.find((o) => o.id === openId)?.status} timeZone={timeZone} onClose={() => setOpenId(null)} />
      <CourierPicker order={assigning} couriers={couriers} onClose={() => setAssigning(null)} />
      <DragOverlay>{dragging && <Card order={dragging} className="rotate-2 cursor-grabbing shadow-2xl" />}</DragOverlay>
    </DndContext>
  )
}

const chip = (on: boolean) =>
  cn('flex h-11 shrink-0 items-center gap-2 rounded-full px-4 font-bold whitespace-nowrap outline-ring focus-visible:outline-2', on ? 'bg-brand-950 text-white' : 'bg-white')

function BoardColumn({ column, orders, dragging, onMove, onOpen, onAssign }: {
  column: Column
  orders: BoardOrder[]
  dragging: BoardOrder | null
  onMove: (order: BoardOrder, to: OrderStatus) => void
  onOpen: (id: string) => void
  onAssign: (order: BoardOrder) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.target })
  const allowed = dragging !== null && accepts(column, dragging)
  const origin = dragging !== null && column.statuses.includes(dragging.status)
  const urgent = column.target === 'PENDING' && orders.length > 0
  const Icon = column.icon
  return (
    <section
      ref={setNodeRef}
      aria-label={column.title}
      className={cn(
        'flex h-[calc(100dvh-17rem-var(--bar))] min-h-96 w-[84vw] max-w-80 shrink-0 snap-start flex-col rounded-[28px] p-2.5 transition-[background-color,opacity] sm:w-72 lg:h-[calc(100dvh-10.5rem-var(--bar))] xl:max-w-none xl:min-w-50 xl:flex-1',
        urgent ? 'bg-primary' : 'bg-brand-100',
        dragging && !allowed && !origin && 'opacity-45',
        allowed && 'outline-2 -outline-offset-2 outline-brand-strong outline-dashed',
        allowed && isOver && 'bg-brand-200'
      )}
    >
      <h2 className={cn('flex items-center gap-2.5 px-2 pt-1 pb-3 text-xl font-extrabold', urgent ? 'text-primary-foreground' : 'text-brand-950')}>
        <Icon aria-hidden className="size-5 shrink-0" />
        <span className="flex-1">{column.title}</span>
        <span>{orders.length}</span>
      </h2>
      <ul className="min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-[20px] [scrollbar-width:thin]">
        {orders.length === 0 && (
          <li className="rounded-[20px] bg-white/60 px-4 py-6 text-center text-brand-950">{allowed ? 'Solte aqui' : column.empty}</li>
        )}
        {orders.map((order) =>
          column.target === 'DELIVERED' ? (
            <li key={order.id} className="relative rounded-[20px] bg-white p-4">
              <button type="button" aria-label={`Ver detalhes do pedido ${order.number}`} onClick={() => onOpen(order.id)} className="absolute inset-0 rounded-[20px] outline-ring focus-visible:outline-2" />
              <p className="flex items-baseline justify-between gap-2">
                <strong className="font-heading text-xl">#{order.number}</strong>
                <strong className="whitespace-nowrap">{formatBRL(order.totalCents)}</strong>
              </p>
              <p className="truncate">{order.customerName}</p>
              <p className={cn('text-sm', order.status === 'DELIVERED' ? 'text-muted-foreground' : 'font-semibold text-destructive')}>{ORDER_STATUS_LABELS[order.status]}{order.status === 'DELIVERED' && order.courier && ` por ${order.courier.name}`}</p>
            </li>
          ) : (
            <DraggableCard key={order.id} order={order} onMove={onMove} onOpen={onOpen} onAssign={onAssign} />
          )
        )}
      </ul>
    </section>
  )
}

function DraggableCard({ order, onMove, onOpen, onAssign }: { order: BoardOrder; onMove: (order: BoardOrder, to: OrderStatus) => void; onOpen: (id: string) => void; onAssign: (order: BoardOrder) => void }) {
  // Sem teclado no arraste: os botões do cartão fazem os mesmos movimentos.
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: order.id })
  return (
    <li ref={setNodeRef} {...listeners} className={cn('cursor-grab [-webkit-touch-callout:none]', isDragging && 'opacity-35')}>
      <Card order={order} onMove={(to) => onMove(order, to)} onOpen={() => onOpen(order.id)} onAssign={() => onAssign(order)} />
    </li>
  )
}

function Card({ order, onMove, onOpen, onAssign, className }: { order: BoardOrder; onMove?: (to: OrderStatus) => void; onOpen?: () => void; onAssign?: () => void; className?: string }) {
  return (
    <article className={cn('rounded-[20px] bg-white p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-2xl leading-none font-extrabold">
          <span className="sr-only">Pedido </span>#{order.number}
        </h3>
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-sm font-semibold whitespace-nowrap text-brand-950">
          <span className="sr-only">Feito às {order.time}, </span>há {order.elapsed}
        </span>
      </div>
      {order.status === 'CONFIRMED' && <p className="mt-2 text-sm font-semibold text-brand-strong">Aceito, falta iniciar</p>}
      <ul className="mt-3 space-y-1.5">
        {order.items.map((item) => (
          <li key={item.id} className="flex gap-2.5">
            <strong className="grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-brand-950 px-1 text-sm text-white">{item.quantity}</strong>
            <span className="min-w-0">
              {item.name}
              {item.options && <span className="block text-sm break-words">{item.options}</span>}
              {item.notes && <strong className="block text-sm break-words text-brand-strong">{item.notes}</strong>}
            </span>
          </li>
        ))}
      </ul>
      {order.notes && <p className="mt-3 rounded-xl bg-brand-50 p-3 text-sm break-words">Recado: {order.notes}</p>}
      <div className="mt-3 border-t pt-3 text-sm">
        <p className="flex gap-2">
          {order.address ? <MapPin aria-hidden className="size-4 shrink-0" /> : <Store aria-hidden className="size-4 shrink-0" />}
          <span className="min-w-0 break-words">{order.address ?? 'Retira na loja'}</span>
        </p>
        {order.status === 'OUT_FOR_DELIVERY' && (
          <div className="mt-2 font-semibold">
            <p className="flex items-center gap-2">
            {order.courier ? <CourierAvatar courier={order.courier} /> : <Motorbike aria-hidden className="size-4 shrink-0" />}
            <span className="min-w-0 break-words">{order.courier ? <><span className="sr-only">Com </span>{order.courier.name}</> : 'Sem entregador'}</span>
            </p>
            <button type="button" onClick={onAssign} className="flex min-h-11 items-center gap-2 rounded-lg text-left underline-offset-4 outline-ring hover:underline focus-visible:outline-2">
              <ArrowLeftRight aria-hidden className="size-4 shrink-0" /> {order.courier ? 'Trocar entregador' : 'Escolher entregador'}
              <span className="sr-only"> do pedido {order.number}</span>
            </button>
          </div>
        )}
        {order.routeUrl && (
          <a href={order.routeUrl} target="_blank" rel="noreferrer" draggable={false} className="flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline">
            <Navigation aria-hidden className="size-4 shrink-0" /> Abrir rota
          </a>
        )}
        <a href={order.whatsapp} target="_blank" rel="noreferrer" draggable={false} className="flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline">
          <MessageCircle aria-hidden className="size-4 shrink-0" /> <span className="min-w-0 truncate">{order.customerName}</span>
          <span className="sr-only"> no WhatsApp</span>
        </a>
      </div>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {PAYMENT_METHOD_LABELS[order.payment]}
          {order.changeForCents !== null && `, troco para ${formatBRL(order.changeForCents)}`}
        </span>
        <strong className="font-heading text-xl whitespace-nowrap">{formatBRL(order.totalCents)}</strong>
      </p>
      {onOpen && (
        <button type="button" onClick={onOpen} className="mt-3 h-11 w-full rounded-full bg-brand-50 font-bold text-brand-950 outline-ring hover:bg-brand-100 focus-visible:outline-2">
          Ver detalhes<span className="sr-only"> do pedido {order.number}</span>
        </button>
      )}
      {onMove && <OrderActions number={order.number} status={order.status} fulfillment={order.fulfillment} onMove={onMove} />}
    </article>
  )
}
