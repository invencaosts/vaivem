'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Foto com prévia antes de salvar. `onPreview` alimenta a prévia do site. */
export function ImageField({ name, label, current, className, contain, removable, onPreview }: {
  name: string
  label: string
  current: string | null
  className?: string
  contain?: boolean
  removable?: boolean
  onPreview?: (url: string | null) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [removed, setRemoved] = useState(false)
  useEffect(() => () => { if (chosen) URL.revokeObjectURL(chosen) }, [chosen])
  const shown = chosen ?? (removed ? null : current)
  return (
    <div>
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <div className={cn('relative', className)}>
        <label className="group relative grid size-full cursor-pointer place-items-center overflow-hidden rounded-[20px] bg-brand-50 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <input
            ref={input}
            type="file"
            name={name}
            aria-label={label}
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              const url = file ? URL.createObjectURL(file) : null
              setChosen(url)
              onPreview?.(url ?? (removed ? null : current))
            }}
          />
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- prévia local, sem otimização
            <img src={shown} alt="" className={cn('absolute inset-0 size-full', contain ? 'object-contain p-3' : 'object-cover')} />
          ) : (
            <span className="flex flex-col items-center gap-1.5 p-3 text-sm font-semibold text-brand-strong">
              <ImagePlus aria-hidden className="size-7" /> Escolher foto
            </span>
          )}
          {shown && !contain && <span className="absolute bottom-3 left-3 rounded-full bg-white px-4 py-2 text-sm font-bold text-ink">Trocar foto</span>}
        </label>
        {shown && (chosen || removable) && (
          <button
            type="button"
            aria-label={`Remover ${label.toLowerCase()}`}
            onClick={() => {
              if (input.current) input.current.value = ''
              // Primeiro desfaz a troca; sem troca pendente, remove a foto salva.
              if (!chosen) setRemoved(true)
              onPreview?.(chosen && !removed ? current : null)
              setChosen(null)
            }}
            className="absolute -top-2 -right-2 grid size-11 place-items-center rounded-full bg-white text-ink shadow-md outline-ring focus-visible:outline-2"
          >
            <X className="size-5" />
          </button>
        )}
      </div>
      {removed && !chosen && <input type="hidden" name={`${name}-remove`} value="1" />}
    </div>
  )
}
