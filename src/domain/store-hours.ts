/**
 * Horário de funcionamento e situação aberto/fechado da loja.
 *
 * Cada linha de `store_business_hours` é um intervalo dentro de UM único dia
 * (0 = domingo .. 6 = sábado, igual a `Date#getDay()`/`EXTRACT(DOW)` do
 * Postgres). Expediente que atravessa meia-noite é dividido em duas linhas
 * pelo service — este módulo não precisa lidar com isso.
 *
 * Lógica pura, sem IO: recebe os intervalos já carregados e o instante atual,
 * devolve se a loja está aberta e, se fechada, o próximo instante de abertura.
 */
import { timeZoneOffsetMinutes } from './datetime'

export interface BusinessHourInterval {
  weekday: number // 0-6, domingo a sábado
  /** "HH:mm" ou "HH:mm:ss", hora local da loja. */
  opensAt: string
  closesAt: string
}

export interface StoreOpenState {
  open: boolean
  /** ISO-8601 UTC do próximo instante de abertura, ou null se não há horário configurado. */
  nextOpensAt: string | null
}

function toSeconds(hhmm: string): number {
  const [h, m, s] = hhmm.split(':').map((v) => Number(v))
  return (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0)
}

interface LocalParts {
  year: number
  month: number
  day: number
  weekday: number
  secondsOfDay: number
}

/** Decompõe um instante UTC nas partes locais da loja, incluindo dia da semana. */
function localParts(reference: Date, timeZone: string): LocalParts {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const parts = dtf.formatToParts(reference)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const weekday = WEEKDAYS.indexOf(get('weekday'))
  const hour = Number(get('hour'))
  const minute = Number(get('minute'))
  const second = Number(get('second'))
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: weekday < 0 ? 0 : weekday,
    secondsOfDay: hour * 3600 + minute * 60 + second,
  }
}

/** Converte um Y-M-D + segundos-do-dia locais para instante UTC ISO. */
function localToUtcIso(
  year: number,
  month: number,
  day: number,
  secondsOfDay: number,
  timeZone: string
): string {
  // Aproxima com o offset ao meio-dia daquele dia (evita virada de DST no instante exato).
  const approxNoonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  const offsetMinutes = timeZoneOffsetMinutes(approxNoonUtc, timeZone)
  const localMs = Date.UTC(year, month - 1, day, 0, 0, 0) + secondsOfDay * 1000
  return new Date(localMs - offsetMinutes * 60_000).toISOString()
}

/**
 * Situação aberto/fechado no instante `reference` (padrão: agora) e o próximo
 * horário de abertura, varrendo até 8 dias à frente (cobre o caso do dia
 * atual não ter mais intervalo e a próxima abertura ser só na semana seguinte).
 */
export function computeStoreOpenState(
  hours: readonly BusinessHourInterval[],
  timeZone: string,
  reference: Date = new Date()
): StoreOpenState {
  // Loja que ainda não configurou horário fica ABERTA por padrão — não faz
  // sentido bloquear pedidos de uma loja nova só porque o dono não preencheu
  // essa tela ainda. Uma vez configurado, o horário passa a valer de verdade.
  if (hours.length === 0) return { open: true, nextOpensAt: null }

  const now = localParts(reference, timeZone)

  const today = hours.filter((h) => h.weekday === now.weekday)
  for (const interval of today) {
    const opens = toSeconds(interval.opensAt)
    const closes = toSeconds(interval.closesAt)
    if (now.secondsOfDay >= opens && now.secondsOfDay < closes) {
      return { open: true, nextOpensAt: null }
    }
  }

  // Próxima abertura: hoje (intervalo futuro) até 7 dias à frente.
  for (let offset = 0; offset <= 7; offset++) {
    const weekday = (now.weekday + offset) % 7
    const candidates = hours
      .filter((h) => h.weekday === weekday)
      .slice()
      .sort((a, b) => toSeconds(a.opensAt) - toSeconds(b.opensAt))

    for (const interval of candidates) {
      const opens = toSeconds(interval.opensAt)
      if (offset === 0 && opens <= now.secondsOfDay) continue

      const dayMs = Date.UTC(now.year, now.month - 1, now.day) + offset * 86_400_000
      const target = new Date(dayMs)
      const y = target.getUTCFullYear()
      const m = target.getUTCMonth() + 1
      const d = target.getUTCDate()
      return { open: false, nextOpensAt: localToUtcIso(y, m, d, opens, timeZone) }
    }
  }

  return { open: false, nextOpensAt: null }
}

/**
 * Divide um intervalo que atravessa a meia-noite em duas linhas do mesmo dia.
 * Ex.: sexta 22:00 -> 02:00 vira [sexta 22:00-23:59:59, sábado 00:00-02:00].
 * Usado pelo service ao salvar horários; não persiste nada sozinho.
 */
export function splitOvernightInterval(interval: BusinessHourInterval): BusinessHourInterval[] {
  if (toSeconds(interval.closesAt) > toSeconds(interval.opensAt)) return [interval]
  const nextWeekday = (interval.weekday + 1) % 7
  return [
    { weekday: interval.weekday, opensAt: interval.opensAt, closesAt: '23:59:59' },
    { weekday: nextWeekday, opensAt: '00:00:00', closesAt: interval.closesAt },
  ]
}

/** Dois intervalos do mesmo dia se sobrepõem? Usado para validar cadastro. */
export function intervalsOverlap(a: BusinessHourInterval, b: BusinessHourInterval): boolean {
  if (a.weekday !== b.weekday) return false
  return (
    toSeconds(a.opensAt) < toSeconds(b.closesAt) && toSeconds(b.opensAt) < toSeconds(a.closesAt)
  )
}
