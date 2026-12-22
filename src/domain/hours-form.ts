import { splitOvernightInterval, type BusinessHourInterval } from './store-hours'

export interface DayHours {
  opensAt: string
  closesAt: string
}
const END = '23:59:59'
const short = (time: string) => time.slice(0, 5)

/** Um horário por dia, como no formulário; fechar depois da meia-noite vira dois intervalos. */
export function toIntervals(week: (DayHours | null)[]): BusinessHourInterval[] {
  return week.flatMap((day, weekday) =>
    day
      ? splitOvernightInterval({ weekday, ...day }).filter((i) => short(i.opensAt) !== short(i.closesAt))
      : []
  )
}

/** Caminho inverso de `toIntervals`. */
export function fromIntervals(rows: readonly BusinessHourInterval[]): (DayHours | null)[] {
  const endsAtMidnight = (weekday: number) =>
    rows.some((r) => r.weekday === weekday && r.closesAt === END)
  return Array.from({ length: 7 }, (_, weekday) => {
    const row = rows.find(
      (r) => r.weekday === weekday && !(short(r.opensAt) === '00:00' && endsAtMidnight((weekday + 6) % 7))
    )
    if (!row) return null
    if (row.closesAt !== END) return { opensAt: short(row.opensAt), closesAt: short(row.closesAt) }
    const rest = rows.find((r) => r.weekday === (weekday + 1) % 7 && short(r.opensAt) === '00:00')
    return { opensAt: short(row.opensAt), closesAt: rest ? short(rest.closesAt) : '00:00' }
  })
}
