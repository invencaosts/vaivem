'use client'

import { useId } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

interface Props {
  label: string
  name: string
  options: { value: string; label: string }[]
  defaultValue?: string
  value?: string
  onValueChange?: (value: string) => void
  className?: string
}

/** Lista de opções no padrão do Vaivém. Vai no envio do formulário pelo `name`. */
export function SelectField({ label, name, options, className, ...select }: Props) {
  const id = useId()
  return (
    <div className={cn('block', className)}>
      <span id={id} className="mb-1.5 block text-sm font-semibold">{label}</span>
      <Select name={name} {...select}>
        <SelectTrigger
          aria-labelledby={id}
          className="w-full rounded-xl bg-background px-4 text-base font-medium hover:border-brand-300 data-open:border-brand-strong data-[size=default]:h-12 [&>svg]:size-5 [&>svg]:text-brand-strong [&>svg]:transition-transform data-open:[&>svg]:rotate-180"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" sideOffset={6} className="max-h-72 rounded-2xl p-1.5 shadow-xl ring-brand-950/10">
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              className="min-h-11 cursor-pointer rounded-xl pr-10 pl-3 text-base focus:bg-brand-50 focus:text-brand-950 data-[state=checked]:font-bold [&>span:first-child]:right-3 [&>span:first-child]:text-brand-strong"
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
