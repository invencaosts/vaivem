'use client'

import { useId, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

const iso = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
const show = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const arrow = 'grid size-11 place-items-center rounded-full outline-ring hover:bg-brand-50 focus-visible:outline-2'

/** Data em calendário próprio, no lugar do que muda em cada navegador. */
export function DateField({ label, name, defaultValue = '', today, clearable, hint }: { label: string; name: string; defaultValue?: string; today: string; clearable?: string; hint?: string }) {
  const id = useId()
  const [value, setValue] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState((defaultValue || today).slice(0, 7))
  const [y, m] = month.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const pick = (next: string) => {
    setValue(next)
    setOpen(false)
  }
  return (
    <div>
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setMonth((value || today).slice(0, 7)) }}>
        <PopoverTrigger type="button" id={id} aria-labelledby={`${id}-label ${id}`} className="flex h-12 w-full items-center justify-between rounded-xl border border-input bg-background px-4 font-medium outline-none hover:border-brand-300 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-open:border-brand-strong">
          <span className={cn(!value && 'text-muted-foreground')}>{value ? show(value, { day: '2-digit', month: '2-digit', year: 'numeric' }) : (clearable ?? 'Escolher')}</span>
          <CalendarDays aria-hidden className="size-5 text-brand-strong" />
        </PopoverTrigger>
        <PopoverContent align="start" aria-label={label} className="w-80">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Mês anterior" onClick={() => setMonth(iso(y, m - 2, 1).slice(0, 7))} className={arrow}><ChevronLeft className="size-5" /></button>
            <strong aria-live="polite" className="first-letter:uppercase">{show(`${month}-01`, { month: 'long', year: 'numeric' })}</strong>
            <button type="button" aria-label="Próximo mês" onClick={() => setMonth(iso(y, m, 1).slice(0, 7))} className={arrow}><ChevronRight className="size-5" /></button>
          </div>
          <div aria-hidden className="mt-1 grid grid-cols-7 text-center text-sm text-muted-foreground">
            {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i} className="py-1">{d}</span>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: total }, (_, index) => {
              const date = iso(y, m - 1, index + 1)
              return (
                <button
                  key={date}
                  type="button"
                  aria-label={show(date, { dateStyle: 'long' })}
                  aria-pressed={date === value}
                  style={index === 0 ? { gridColumnStart: first + 1 } : undefined}
                  onClick={() => pick(date)}
                  className={cn(
                    'grid aspect-square place-items-center rounded-full font-semibold outline-ring hover:bg-brand-100 focus-visible:outline-2',
                    date === today && 'text-brand-strong underline underline-offset-4',
                    date === value && 'bg-primary text-primary-foreground no-underline hover:bg-primary'
                  )}
                >
                  {index + 1}
                </button>
              )
            })}
          </div>
          {clearable && value && <button type="button" onClick={() => pick('')} className="mt-2 h-11 w-full rounded-full bg-brand-50 font-bold text-brand-950 hover:bg-brand-100">{clearable}</button>}
        </PopoverContent>
      </Popover>
      {hint && <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>}
    </div>
  )
}
