'use client'

import { useId, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface SearchOption { value: string; label: string; detail?: string }
const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Lista com busca. Com `name`, a escolha vai no envio do formulário. */
export function SearchSelect({ label, name, options, defaultValue = '', value: controlled, values, placeholder = 'Escolher', searchPlaceholder = 'Buscar', onPick, className, triggerClassName, display, error, triggerId, hideLabel }: {
  label: string
  name?: string
  options: SearchOption[]
  defaultValue?: string
  /** Vários marcados: a lista continua aberta e cada toque liga ou desliga. */
  values?: readonly string[]
  /** Valor controlado por quem usa; a escolha chega em `onPick`. */
  value?: string
  error?: string
  triggerId?: string
  hideLabel?: boolean
  triggerClassName?: string
  placeholder?: string
  searchPlaceholder?: string
  /** Avisa a escolha. Sem `name`, o campo volta a ficar vazio, pronto para a próxima. */
  onPick?: (value: string) => void
  className?: string
  display?: (option: SearchOption) => ReactNode
}) {
  const id = useId()
  const [own, setValue] = useState(defaultValue)
  const value = controlled ?? own
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const found = options.filter((o) => plain(`${o.label} ${o.detail ?? ''}`).includes(plain(query.trim())))
  const selected = options.find((o) => o.value === value)
  const isOn = (option: SearchOption) => (values ? values.includes(option.value) : option.value === value)
  const pick = (option: SearchOption | undefined) => {
    if (!option) return
    if (name) setValue(option.value)
    onPick?.(option.value)
    if (!values) setOpen(false)
  }
  const moveTo = (index: number) => {
    const next = Math.max(0, Math.min(found.length - 1, index))
    setCursor(next)
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div className={cn('block', className)}>
      <span id={`${id}-label`} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-semibold'}>{label}</span>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover open={open} onOpenChange={(next) => { setOpen(next); setQuery(''); setCursor(Math.max(0, options.findIndex((o) => o.value === value))) }}>
        <PopoverTrigger
          type="button"
          id={triggerId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          role="combobox"
          aria-expanded={open}
          aria-labelledby={`${id}-label`}
          className={cn('flex h-12 w-full items-center justify-between gap-2 rounded-xl border border-input bg-background px-4 text-left font-medium outline-none hover:border-brand-300 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive data-open:border-brand-strong [&>svg]:transition-transform data-open:[&>svg]:rotate-180', triggerClassName)}
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>{selected ? (display?.(selected) ?? selected.label) : placeholder}</span>
          <ChevronDown aria-hidden className="size-5 shrink-0 text-brand-strong" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-1.5">
          <label className="flex h-11 items-center gap-2 rounded-xl bg-brand-50 px-3 text-brand-950">
            <Search aria-hidden className="size-5 shrink-0 text-brand-strong" />
            <input
              autoFocus
              value={query}
              placeholder={searchPlaceholder}
              aria-label={`Buscar em ${label}`}
              aria-controls={`${id}-list`}
              aria-activedescendant={found[cursor] ? `${id}-${cursor}` : undefined}
              className="min-w-0 flex-1 bg-transparent text-base outline-none"
              onChange={(event) => { setQuery(event.target.value); setCursor(0) }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') { event.preventDefault(); moveTo(cursor + 1) }
                if (event.key === 'ArrowUp') { event.preventDefault(); moveTo(cursor - 1) }
                if (event.key === 'Enter') { event.preventDefault(); pick(found[cursor]) }
              }}
            />
          </label>
          <ul id={`${id}-list`} role="listbox" aria-multiselectable={values ? true : undefined} aria-label={label} className="mt-1.5 max-h-64 overflow-y-auto overscroll-contain" onWheel={(event) => event.stopPropagation()}>
            {found.length === 0 && <li className="px-3 py-4 text-center text-muted-foreground">Nada encontrado</li>}
            {found.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={isOn(option)}
                onPointerMove={() => setCursor(index)}
                onClick={() => pick(option)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5', index === cursor && 'bg-brand-50 text-brand-950', isOn(option) && 'font-bold')}
              >
                <span className="min-w-0 flex-1 leading-tight">
                  {option.label}
                  {option.detail && <span className="block text-sm font-normal text-muted-foreground">{option.detail}</span>}
                </span>
                {isOn(option) && <Check aria-hidden className="size-5 text-brand-strong" />}
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-destructive">{error}</p>}
    </div>
  )
}
