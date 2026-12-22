/** Envios já feitos, contados no banco antes de cada novo código. */
export interface SendCounts {
  secondsSinceLastToPhone: number | null
  phoneHour: number
  phoneDay: number
  ipHour: number
  storeMinute: number
  storeHour: number
  storeDay: number
}

const RESEND_SECONDS = 60
const PHONE = { hour: 3, day: 6 }
const IP_HOUR = 8
const STORE = { minute: 6, hour: 60, day: 300 }
/** Número recém-conectado é o que o WhatsApp mais bloqueia: começa devagar. */
const NEW_STORE = { minute: 3, hour: 20, day: 80 }
const WARMUP_DAYS = 7

export const storeLimits = (since: Date | null, now = new Date()) =>
  since && now.getTime() - since.getTime() >= WARMUP_DAYS * 86_400_000 ? STORE : NEW_STORE

/** Motivo para não enviar agora, ou null se pode. */
export function checkSend(counts: SendCounts, limits: typeof STORE): string | null {
  const wait = RESEND_SECONDS - (counts.secondsSinceLastToPhone ?? RESEND_SECONDS)
  if (wait > 0) return `Aguarde ${Math.ceil(wait)} segundos para pedir outro código.`
  if (counts.phoneDay >= PHONE.day) return 'Limite de códigos de hoje para este número. Tente amanhã.'
  if (counts.phoneHour >= PHONE.hour || counts.ipHour >= IP_HOUR) return 'Muitos códigos pedidos. Tente de novo em uma hora.'
  if (counts.storeMinute >= limits.minute) return 'Muita gente entrando agora. Tente em um minuto.'
  if (counts.storeHour >= limits.hour || counts.storeDay >= limits.day) {
    return 'Muitos códigos enviados agora. Tente mais tarde; você pode pedir sem entrar.'
  }
  return null
}
