'use client'

import { useState } from 'react'
import { formatBRL } from '@/domain/money'

export interface ChartPoint { label: string; longLabel: string; salesCents: number; orders: number }

/** Teto redondo para o eixo: 1, 2, 2,5 ou 5 vezes uma potência de dez. */
function niceMax(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  return ([1, 2, 2.5, 5, 10].find((m) => m * power >= value) ?? 10) * power
}
const short = (cents: number) =>
  `R$ ${new Intl.NumberFormat('pt-BR', { notation: cents >= 1_000_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(cents / 100)}`

/** Colunas de uma série só, sobre o tom escuro da marca. */
export function SalesChart({ points }: { points: ChartPoint[] }) {
  const [active, setActive] = useState<number | null>(null)
  const max = niceMax(Math.max(...points.map((p) => p.salesCents)))
  const every = Math.ceil(points.length / 7)
  const shown = active === null ? null : points[active]
  return (
    <figure>
      <div className="relative h-52" onPointerLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((step) => (
          <div key={step} aria-hidden className="absolute inset-x-0 border-t border-brand-800" style={{ bottom: `${step * 100}%` }}>
            {step > 0 && <span className="absolute top-1 left-0 text-xs text-brand-200">{short(max * step)}</span>}
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 left-16 flex items-end">
          {points.map((point, index) => (
            <button
              key={point.longLabel}
              type="button"
              aria-label={`${point.longLabel}: ${formatBRL(point.salesCents)}, ${point.orders} pedidos`}
              onPointerEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className="group flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none"
            >
              <span
                className={`w-full max-w-6 rounded-t-[4px] bg-brand-on-dark transition-opacity group-focus-visible:outline-2 group-focus-visible:outline-white ${active !== null && active !== index ? 'opacity-45' : ''}`}
                style={{ height: `${(point.salesCents / max) * 100}%` }}
              />
            </button>
          ))}
        </div>
        {shown && active !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl bg-white px-3 py-2 text-center whitespace-nowrap text-ink shadow-lg"
            style={{ left: `clamp(5rem, calc(4rem + (100% - 4rem) * ${(active + 0.5) / points.length}), calc(100% - 5rem))` }}
          >
            <strong className="block font-heading text-lg leading-tight">{formatBRL(shown.salesCents)}</strong>
            <span className="text-sm text-muted-foreground">{shown.longLabel}, {shown.orders} {shown.orders === 1 ? 'pedido' : 'pedidos'}</span>
          </div>
        )}
      </div>
      <div aria-hidden className="mt-2 flex pl-16 text-xs text-brand-200">
        {points.map((point, index) => (
          <span key={point.longLabel} className="flex min-w-0 flex-1 justify-center">
            <span className="whitespace-nowrap">{index % every === 0 ? point.label : ''}</span>
          </span>
        ))}
      </div>
    </figure>
  )
}
