'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Textarea } from '@/components/ui/textarea'
import { DomainError } from '@/domain/errors'
import { formatBRL } from '@/domain/money'
import { requiredCount, resolveOptions, unitPrice, type OptionGroup } from '@/domain/options'
import { useCart } from '@/lib/cart'
import { cn } from '@/lib/utils'
import type { MenuProduct } from '@/server/storefront'
import { Quantity } from './quantity'

const hint = (group: OptionGroup) => {
  const min = requiredCount(group)
  if (min === 0) return group.max === 1 ? 'Escolha uma, se quiser' : `Escolha até ${group.max}`
  return min === group.max ? `Escolha ${min}` : `Escolha de ${min} a ${group.max}`
}

/** Adicionais, observação e quantidade, com o total mudando na hora. */
export function ProductOptions({ slug, product, onAdded, className }: { slug: string; product: MenuProduct; onAdded: (form: HTMLFormElement) => void; className?: string }) {
  const cart = useCart(slug)
  const form = useRef<HTMLFormElement>(null)
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [missing, setMissing] = useState<string | null>(null)
  const limit = Math.min(99, product.stock ?? 99) - cart.countOf(product.id)
  if (product.stock === 0) return <p className="mt-6 text-lg font-bold">Esgotado por hoje.</p>
  if (limit <= 0) return <p className="mt-6 text-lg font-bold">Você já colocou na sacola tudo que temos.</p>

  const count = (group: OptionGroup) => group.options.filter((o) => chosen.includes(o.id)).length
  function toggle(group: OptionGroup, id: string) {
    setMissing(null)
    setChosen((all) => {
      if (all.includes(id)) return all.filter((x) => x !== id)
      // Com uma escolha só, tocar em outra troca.
      return [...(group.max === 1 ? all.filter((x) => !group.options.some((o) => o.id === x)) : all), id]
    })
  }
  return (
    <form
      ref={form}
      className={cn('flex flex-col gap-6', className)}
      onSubmit={(event) => {
        event.preventDefault()
        const incomplete = product.groups.find((g) => count(g) < requiredCount(g))
        if (incomplete) {
          setMissing(incomplete.id)
          document.getElementById(`grupo-${incomplete.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          return
        }
        try {
          resolveOptions(product.groups, chosen)
        } catch (error) {
          return void toast.error(error instanceof DomainError ? error.message : 'Confira as opções.')
        }
        cart.add(product.id, quantity, notes.trim(), chosen)
        toast.success(`${product.name} na sacola`)
        if (form.current) onAdded(form.current)
      }}
    >
      {product.groups.map((group) => {
        const done = count(group) >= requiredCount(group)
        const full = group.max > 1 && count(group) >= group.max
        return (
          <fieldset key={group.id} id={`grupo-${group.id}`} aria-describedby={`dica-${group.id}`}>
            <legend className="contents">
              <span className="flex items-center justify-between gap-3">
                <span className="font-heading text-xl font-extrabold">{group.name}</span>
                {group.min > 0 && (
                  <span className={cn('rounded-full px-3 py-1 text-sm font-bold transition-colors', done ? 'bg-brand-50 text-brand-950' : 'bg-brand-950 text-white')}>{done ? 'Pronto' : 'Obrigatório'}</span>
                )}
              </span>
            </legend>
            <p id={`dica-${group.id}`} role={missing === group.id ? 'alert' : undefined} className={cn('mb-2', missing === group.id ? 'font-bold text-destructive' : 'text-muted-foreground')}>
              {missing === group.id ? `${hint(group)} para continuar` : hint(group)}
            </p>
            <ul className={cn('divide-y overflow-hidden rounded-3xl border-2', missing === group.id && 'border-destructive')}>
              {group.options.map((option) => {
                const on = chosen.includes(option.id)
                return (
                  <li key={option.id}>
                    <label className={cn('flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 transition-colors has-focus-visible:bg-brand-50', on ? 'bg-brand-50 text-brand-950' : full && 'opacity-45')}>
                      <span className="min-w-0 flex-1 font-semibold">{option.name}</span>
                      {option.priceCents > 0 && <span className="whitespace-nowrap">+ {formatBRL(option.priceCents)}</span>}
                      <input
                        type={group.max === 1 && group.min > 0 ? 'radio' : 'checkbox'}
                        name={`grupo-${group.id}`}
                        checked={on}
                        disabled={!on && full}
                        onChange={() => toggle(group, option.id)}
                        className="size-6 shrink-0"
                      />
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        )
      })}
      <label className="flex flex-col gap-2 font-heading text-xl font-extrabold">
        Alguma observação?
        <Textarea
          value={notes}
          maxLength={300}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex.: sem cebola"
          className="min-h-20 rounded-3xl p-4 font-sans text-base font-normal md:text-base"
        />
      </label>
      <div className="sticky bottom-0 z-10 -mx-5 flex gap-3 border-t bg-white px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Quantity value={quantity} label={product.name} onChange={(v) => setQuantity(Math.max(1, Math.min(limit, v)))} />
        <button
          type="submit"
          className="flex h-14 flex-1 items-center justify-between gap-3 rounded-full bg-primary px-6 text-lg font-bold text-primary-foreground outline-offset-2 outline-ring transition-transform focus-visible:outline-2 active:scale-[.98]"
        >
          <span>Adicionar</span>
          <span className="whitespace-nowrap">{formatBRL(unitPrice(product, chosen) * quantity)}</span>
        </button>
      </div>
    </form>
  )
}
