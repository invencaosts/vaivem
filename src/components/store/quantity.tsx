import { Minus, Plus } from 'lucide-react'

export function Quantity({
  value,
  label,
  onChange,
}: {
  value: number
  label: string
  onChange: (value: number) => void
}) {
  const button = 'grid size-11 place-items-center rounded-full outline-ring focus-visible:outline-2'
  return (
    <div className="flex items-center rounded-full bg-muted">
      <button type="button" aria-label={`Menos ${label}`} className={button} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" />
      </button>
      <strong aria-live="polite" className="min-w-6 text-center">
        {value}
      </strong>
      <button type="button" aria-label={`Mais ${label}`} className={button} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" />
      </button>
    </div>
  )
}
