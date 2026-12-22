'use client'

import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Pipette } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { hexToHsv, hsvToHex, type Hsv } from '@/lib/hsv'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const thumb = 'pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-white shadow-md ring-1 ring-black/25'

/** Seletor de cor próprio, igual em qualquer sistema ou navegador. */
export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Matiz fica guardado aqui: em preto e cinza o hexadecimal não diz qual era.
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value))
  const [text, setText] = useState(value)
  const current = hsvToHex(hsv) === value ? hsv : hexToHsv(value)
  const update = (next: Hsv) => {
    const hex = hsvToHex(next)
    setHsv(next)
    setText(hex)
    onChange(hex)
  }
  const drag = (apply: (x: number, y: number) => void) => {
    const read = (event: PointerEvent<HTMLElement>) => {
      const box = event.currentTarget.getBoundingClientRect()
      apply(clamp((event.clientX - box.left) / box.width), clamp((event.clientY - box.top) / box.height))
    }
    return {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        read(event)
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) read(event)
      },
    }
  }
  const arrows = (apply: (x: number, y: number) => void) => (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key]
    if (!step) return
    event.preventDefault()
    apply(step[0], step[1])
  }
  return (
    <Popover onOpenChange={(open) => open && setText(value)}>
      <PopoverTrigger type="button" className="flex h-12 items-center gap-2.5 rounded-full bg-brand-50 pr-5 pl-1.5 font-bold text-brand-950 outline-offset-2 outline-ring hover:bg-brand-100 focus-visible:outline-2">
        <span aria-hidden className="grid size-9 place-items-center rounded-full bg-[conic-gradient(#f43f5e,#f59e0b,#84cc16,#06b6d4,#6366f1,#d946ef,#f43f5e)]">
          <span className="size-5 rounded-full border-2 border-white" style={{ background: value }} />
        </span>
        Outra cor
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Escolher cor" className="w-80 space-y-4">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Intensidade e brilho"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(current.s * 100)}
          aria-valuetext={`Intensidade ${Math.round(current.s * 100)}%, brilho ${Math.round(current.v * 100)}%`}
          className="relative h-44 cursor-crosshair touch-none rounded-2xl outline-offset-3 outline-ring focus-visible:outline-2"
          style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${current.h} 100% 50%))` }}
          onKeyDown={arrows((x, y) => update({ ...current, s: clamp(current.s + x * 0.04), v: clamp(current.v + y * 0.04) }))}
          {...drag((x, y) => update({ ...current, s: x, v: 1 - y }))}
        >
          <span className={thumb} style={{ left: `${current.s * 100}%`, top: `${(1 - current.v) * 100}%`, background: value }} />
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Matiz"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(current.h)}
          className="relative h-5 cursor-ew-resize touch-none rounded-full bg-[linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)] outline-offset-3 outline-ring focus-visible:outline-2"
          onKeyDown={arrows((x, y) => update({ ...current, h: (current.h + (x + y) * 4 + 360) % 360 }))}
          {...drag((x) => update({ ...current, h: Math.min(359.9, x * 360) }))}
        >
          <span className={thumb} style={{ left: `${(current.h / 360) * 100}%`, top: '50%', background: `hsl(${current.h} 100% 50%)` }} />
        </div>
        <label className="flex items-center gap-3 font-semibold">
          <Pipette aria-hidden className="size-5 text-brand-strong" /> Código
          <Input
            value={text}
            maxLength={7}
            spellCheck={false}
            className="h-11 flex-1 rounded-xl px-3 font-mono text-base md:text-base"
            onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
            onChange={(event) => {
              const next = event.target.value.startsWith('#') ? event.target.value : `#${event.target.value}`
              setText(next)
              if (/^#[0-9a-f]{6}$/i.test(next)) {
                setHsv(hexToHsv(next.toLowerCase()))
                onChange(next.toLowerCase())
              }
            }}
          />
        </label>
      </PopoverContent>
    </Popover>
  )
}
