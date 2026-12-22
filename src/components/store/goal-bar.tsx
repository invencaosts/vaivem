import { Motorbike } from 'lucide-react'
import { formatBRL } from '@/domain/money'
import { cn } from '@/lib/utils'

/** A motinho anda conforme a sacola enche: primeiro até o pedido mínimo, depois até a entrega grátis. */
export function GoalBar({ subtotal, minimumCents, freeFromCents, className }: { subtotal: number; minimumCents: number; freeFromCents: number | null; className?: string }) {
  const goal = subtotal < minimumCents ? minimumCents : freeFromCents
  if (subtotal <= 0 || !goal) return null
  const done = subtotal >= goal
  const percent = Math.min(100, (subtotal / goal) * 100)
  return (
    <div className={cn('rounded-3xl bg-white px-4 pt-2.5 pb-3.5 text-ink', className)}>
      <p role="status" className="text-sm leading-tight">
        {done ? <strong>Entrega grátis liberada!</strong> : <>Faltam <strong>{formatBRL(goal - subtotal)}</strong> para {goal === minimumCents && subtotal < minimumCents ? 'o pedido mínimo' : 'a entrega grátis'}</>}
      </p>
      <div aria-hidden className="relative mt-4 mr-4 ml-4 h-2 rounded-full bg-brand-100">
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${percent}%` }} />
        <span className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary text-primary-foreground ring-3 ring-white transition-[left] duration-700 ease-out" style={{ left: `${percent}%` }}>
          <Motorbike key={subtotal} className="size-5 motion-safe:animate-[empinar_.7s_ease-out]" />
        </span>
      </div>
    </div>
  )
}
