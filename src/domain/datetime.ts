/**
 * Datas e fuso horário.
 *
 * REGRA: tudo é persistido e trafegado em UTC, sempre ISO-8601 com offset.
 * A conversão para o fuso da loja acontece SOMENTE na apresentação.
 */

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo'

/** Instante atual em ISO-8601 UTC. Ponto único de "agora" do sistema. */
export function nowIso(): string {
  return new Date().toISOString()
}

export function toIso(value: Date | string | number): string {
  return new Date(value).toISOString()
}

/** Formata data e hora no padrão brasileiro: 14/08/2026 15:42 */
export function formatDateTime(value: string | Date, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(value))
}

/** Formata apenas a data: 14/08/2026 */
export function formatDate(value: string | Date, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone }).format(new Date(value))
}

/** Formata apenas a hora: 15:42 */
export function formatTime(value: string | Date, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short', timeZone }).format(new Date(value))
}

/** Formata hora com segundos: 15:42:07 — usado no diagnóstico de scanner. */
export function formatTimeWithSeconds(value: string | Date, timeZone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('pt-BR', { timeStyle: 'medium', timeZone }).format(new Date(value))
}

/** "agora", "há 5 min", "há 2 h", "há 3 d" — usado no status de dispositivos. */
export function formatRelative(value: string | Date | null, reference: Date = new Date()): string {
  if (value === null) return 'nunca'
  const diffMs = reference.getTime() - new Date(value).getTime()
  const seconds = Math.floor(diffMs / 1000)
  if (seconds < 0) return 'agora'
  if (seconds < 60) return 'agora'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.floor(hours / 24)
  return `há ${days} d`
}

/**
 * Início e fim do dia local da loja, expressos em ISO UTC.
 * Usado nos relatórios "vendas de hoje" — sem isso o corte do dia
 * ficaria em 21:00 no horário de Brasília.
 */
export function localDayRange(
  reference: Date = new Date(),
  timeZone = DEFAULT_TIMEZONE
): { fromIso: string; toIso: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(reference)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  const y = Number(get('year'))
  const m = Number(get('month'))
  const d = Number(get('day'))

  const offsetMinutes = timeZoneOffsetMinutes(reference, timeZone)
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - offsetMinutes * 60_000
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000 - 1

  return { fromIso: new Date(startUtcMs).toISOString(), toIso: new Date(endUtcMs).toISOString() }
}

/** Offset do fuso em minutos (positivo a leste de Greenwich) para um instante. */
export function timeZoneOffsetMinutes(reference: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const parts = dtf.formatToParts(reference)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0')
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second')
  )
  return Math.round((asUtc - reference.getTime()) / 60_000)
}
