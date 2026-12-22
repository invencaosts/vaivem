'use client'

import { X } from 'lucide-react'
import { SearchSelect, type SearchOption } from './search-select'

/** Lista com busca para escolher vários. Os escolhidos ficam embaixo e vão no envio pelo `name`. */
export function PickMany({ label, name, options, values, onChange, placeholder, className }: {
  label: string
  name?: string
  options: SearchOption[]
  values: readonly string[]
  onChange: (values: string[]) => void
  placeholder: string
  className?: string
}) {
  const toggle = (id: string) => onChange(values.includes(id) ? values.filter((v) => v !== id) : [...values, id])
  const chosen = options.filter((o) => values.includes(o.value))
  return (
    <div className={className}>
      {name && chosen.map((o) => <input key={o.value} type="hidden" name={name} value={o.value} />)}
      <SearchSelect
        label={label} options={options} values={values} onPick={toggle} searchPlaceholder="Digite para buscar"
        placeholder={chosen.length === 0 ? placeholder : chosen.length === 1 ? '1 escolhido' : `${chosen.length} escolhidos`}
      />
      {chosen.length > 0 && (
        <ul aria-label={`${label}: escolhidos`} className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {chosen.map((o) => (
            <li key={o.value} className="flex min-h-11 items-center rounded-full bg-brand-50 pl-4 font-semibold text-brand-950">
              {o.label}
              <button type="button" aria-label={`Tirar ${o.label}`} onClick={() => toggle(o.value)} className="grid size-11 place-items-center rounded-full outline-ring hover:bg-brand-100 focus-visible:outline-2">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
