'use client'

import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { assignOrder } from '@/app/s/[slug]/painel/actions'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { confirmModal } from './confirm-modal'

export interface Courier {
  id: string
  name: string
  /** Posição na equipe: cada pessoa fica sempre com a mesma cor. */
  tone: number
}
export interface AvailableCourier extends Courier { load: number[] }

const TONES = ['bg-sky-700', 'bg-rose-700', 'bg-violet-700', 'bg-amber-800', 'bg-teal-700', 'bg-fuchsia-700', 'bg-slate-700', 'bg-lime-800']

export function CourierAvatar({ courier, className }: { courier: Courier; className?: string }) {
  const words = courier.name.split(/\s+/).filter((word) => /^\p{L}/u.test(word))
  return (
    <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white', TONES[courier.tone % TONES.length], className)}>
      {[words[0], words.length > 1 ? words.at(-1) : ''].map((word) => word?.[0] ?? '').join('').toUpperCase()}
    </span>
  )
}

export const orderNumbers = (numbers: number[]) =>
  `${numbers.length === 1 ? '1 entrega' : `${numbers.length} entregas`}: ${new Intl.ListFormat('pt-BR').format(numbers.map((n) => `#${n}`))}`

/** Escolhe quem leva o pedido. Quem já está na rua só recebe outro depois de confirmar. */
export function CourierPicker({ order, couriers, onClose }: {
  order: { id: string; number: number; courier: Courier | null } | null
  couriers: AvailableCourier[]
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const choose = async (courier: AvailableCourier) => {
    if (!order) return
    setBusy(true)
    try {
      let result = await assignOrder(order.id, courier.id)
      if (!result.ok && result.busy) {
        setAsking(true)
        const yes = await confirmModal({
          title: `${courier.name} já está na rua`,
          description: `Está com ${orderNumbers(result.busy)}. Quer mesmo adicionar o pedido #${order.number}?`,
          confirm: 'Sim, adicionar',
        })
        setAsking(false)
        // Voltar mostra a lista de novo, para escolher outra pessoa.
        if (!yes) return
        result = await assignOrder(order.id, courier.id, true)
      }
      if (!result.ok) toast.error(result.error)
      else {
        toast.success(`Pedido #${order.number} a caminho com ${courier.name}`)
        onClose()
      }
    } catch {
      toast.error('Sem conexão. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }
  const list = couriers.filter((c) => c.id !== order?.courier?.id)
  return (
    <Dialog open={order !== null && !asking} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-3 overflow-y-auto rounded-[28px] p-6 text-base sm:max-w-md">
        <DialogTitle className="pr-8 text-2xl font-extrabold">Quem leva o pedido #{order?.number}?</DialogTitle>
        <DialogDescription className="text-base">
          {order?.courier ? `Hoje está com ${order.courier.name}. O pedido passa para quem você escolher.` : 'Ele aparece na hora na tela de entregas da pessoa.'}
        </DialogDescription>
        <ul className="mt-1 space-y-2">
          {list.map((courier) => (
            <li key={courier.id}>
              <button
                type="button" disabled={busy} onClick={() => choose(courier)}
                className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-brand-50 px-4 py-2 text-left outline-ring hover:bg-brand-100 focus-visible:outline-2 disabled:opacity-60"
              >
                <CourierAvatar courier={courier} className="size-10 text-sm" />
                <span className="min-w-0 flex-1 leading-tight">
                  <strong className="block truncate">{courier.name}</strong>
                  <span className="text-sm text-muted-foreground">{courier.load.length > 0 ? `Na rua com ${orderNumbers(courier.load)}` : 'Livre'}</span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
        {list.length === 0 && <p>Não há outra pessoa com acesso a Entregas. Cadastre em Usuários.</p>}
      </DialogContent>
    </Dialog>
  )
}
