'use client'

import { SearchSelect } from '@/components/search-select'

const TIMES = [...Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`), '23:59']

/** Hora de 15 em 15 minutos; mantém um horário quebrado que já estava salvo. */
export function TimeField({ label, name, defaultValue }: { label: string; name: string; defaultValue: string }) {
  const saved = defaultValue.slice(0, 5)
  const times = TIMES.includes(saved) ? TIMES : [...TIMES, saved].sort()
  return <SearchSelect hideLabel label={label} name={name} defaultValue={saved} searchPlaceholder="Ex.: 18:30" options={times.map((t) => ({ value: t, label: t }))} />
}
