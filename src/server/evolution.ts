/** Fala com a Evolution API. Cada loja tem a própria instância; a chave nunca sai do servidor. */
export class EvolutionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const url = process.env.EVOLUTION_URL
  const key = process.env.EVOLUTION_API_KEY
  if (!url || !key) throw new EvolutionError('EVOLUTION_URL ou EVOLUTION_API_KEY não configurada', 0)
  let response: Response
  try {
    response = await fetch(url + path, {
      method,
      headers: { apikey: key, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    })
  } catch {
    throw new EvolutionError('Evolution não respondeu', 0)
  }
  const text = await response.text()
  if (!response.ok) throw new EvolutionError(`Evolution ${method}: ${text.slice(0, 300)}`, response.status)
  return JSON.parse(text) as T
}

const instance = (storeId: string) => `loja-${storeId}`
export type WhatsappState = 'open' | 'connecting' | 'close' | 'missing'

export async function getState(storeId: string): Promise<WhatsappState> {
  try {
    const { instance: found } = await call<{ instance: { state: WhatsappState } }>('GET', `/instance/connectionState/${instance(storeId)}`)
    return found.state
  } catch (error) {
    if (error instanceof EvolutionError && error.status === 404) return 'missing'
    throw error
  }
}

/** Número conectado, já sem o 55. */
export async function getConnectedPhone(storeId: string): Promise<string | null> {
  const [found] = await call<{ ownerJid: string | null }[]>('GET', `/instance/fetchInstances?instanceName=${instance(storeId)}`)
  return found?.ownerJid?.split(/[@:]/)[0].replace(/^55/, '') ?? null
}

export async function getQrCode(storeId: string, state: WhatsappState): Promise<string | null> {
  if (state === 'missing') {
    const created = await call<{ qrcode?: { base64?: string } }>('POST', '/instance/create', {
      instanceName: instance(storeId),
      integration: 'WHATSAPP-BAILEYS',
      qrcode: true,
      groupsIgnore: true,
      readMessages: false,
      alwaysOnline: false,
      syncFullHistory: false,
    })
    return created.qrcode?.base64 ?? null
  }
  const { base64 } = await call<{ base64?: string }>('GET', `/instance/connect/${instance(storeId)}`)
  return base64 ?? null
}

export async function disconnect(storeId: string) {
  // Quem ainda não leu o QR não tem sessão para encerrar; a exclusão resolve os dois casos.
  await call('DELETE', `/instance/logout/${instance(storeId)}`).catch(() => null)
  await call('DELETE', `/instance/delete/${instance(storeId)}`).catch((error: unknown) => {
    if (!(error instanceof EvolutionError && error.status === 404)) throw error
  })
}

/** Confere se o número tem WhatsApp antes de enviar: insistir em número inexistente é sinal de spam. */
export async function sendText(storeId: string, phone: string, text: string): Promise<'sent' | 'no-whatsapp'> {
  const [target] = await call<{ exists: boolean; jid: string }[]>('POST', `/chat/whatsappNumbers/${instance(storeId)}`, {
    numbers: [`55${phone}`],
  })
  if (!target?.exists) return 'no-whatsapp'
  await call('POST', `/message/sendText/${instance(storeId)}`, {
    number: target.jid.split('@')[0],
    text,
    delay: 1200,
    linkPreview: false,
  })
  return 'sent'
}
