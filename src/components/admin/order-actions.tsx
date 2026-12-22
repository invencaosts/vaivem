'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { nextOrderStatuses, type FulfillmentType, type OrderStatus } from '@/domain/order'
import { cn } from '@/lib/utils'
import { confirmModal } from './confirm-modal'
import { buttonClass } from './styles'

const VERBS: Record<OrderStatus, string> = {
  PENDING: '',
  CONFIRMED: 'Aceitar pedido',
  PREPARING: 'Iniciar preparo',
  READY: 'Marcar pronto',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  DELIVERED: 'Marcar entregue',
  CANCELLED: 'Cancelar',
  REJECTED: 'Recusar',
}

export function OrderActions({ number, status, fulfillment, onMove }: { number: number; status: OrderStatus; fulfillment: FulfillmentType; onMove: (to: OrderStatus) => void }) {
  const next = nextOrderStatuses(status, fulfillment).find((s) => s !== 'CANCELLED' && s !== 'REJECTED')
  const stop = status === 'PENDING' ? 'REJECTED' : 'CANCELLED'
  return (
    <div className="mt-3 flex flex-wrap gap-1">
      {next && (
        <button type="button" onClick={() => onMove(next)} className={cn(buttonClass, 'flex-1 px-2 whitespace-nowrap')}>
          {VERBS[next]}
        </button>
      )}
      <button
        type="button"
        onClick={async () => {
          const yes = await confirmModal({
            title: `${VERBS[stop]} o pedido #${number}?`,
            description: 'O cliente vê o aviso na hora e o estoque volta. Não dá para desfazer.',
            confirm: `${VERBS[stop]} pedido`,
            danger: true,
          })
          if (yes) onMove(stop)
        }}
        className="h-12 flex-auto rounded-full px-3 font-semibold text-destructive outline-ring focus-visible:outline-2"
      >
        {VERBS[stop]}
      </button>
    </div>
  )
}

/** Avisa quando chega pedido novo com o painel aberto. */
export function NewOrderAlert({ latest }: { latest: number }) {
  const seen = useRef(latest)
  useEffect(() => {
    if (latest <= seen.current) return
    seen.current = latest
    toast.success(`Chegou o pedido ${latest}`)
    try {
      const audio = new AudioContext()
      const tone = audio.createOscillator()
      const volume = audio.createGain()
      volume.gain.value = 0.2
      tone.frequency.value = 880
      tone.connect(volume).connect(audio.destination)
      tone.start()
      tone.stop(audio.currentTime + 0.5)
      tone.onended = () => void audio.close()
    } catch {
      // Sem áudio, o aviso na tela basta.
    }
  }, [latest])
  return null
}
