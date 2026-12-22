'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { CircleCheck, Smartphone } from 'lucide-react'
import { checkWhatsapp, disconnectWhatsapp } from '@/app/s/[slug]/painel/actions'
import { formatBrazilianPhoneInput } from '@/domain/input'
import { ActionButton } from './confirm-action'
import { buttonClass } from './styles'

const POLL_MS = 4000
/** Para de pedir QR depois de 3 minutos sem leitura. */
const MAX_POLLS = 45

export function WhatsappConnect({ online, phone }: { online: boolean; phone: string | null }) {
  const router = useRouter()
  const [connecting, setConnecting] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, check] = useTransition()

  useEffect(() => {
    if (!connecting) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const poll = async (count: number) => {
      const view = await checkWhatsapp(true).catch(() => ({ ok: false as const, error: 'Sem conexão. Tente de novo.' }))
      if (stopped) return
      if (!view.ok || view.online || count >= MAX_POLLS) {
        setConnecting(false)
        setQr(null)
        if (!view.ok) setError(view.error)
        else if (view.online) router.refresh()
        else setError('O QR code expirou. Gere outro.')
        return
      }
      if (view.qr) setQr(view.qr)
      timer = setTimeout(() => void poll(count + 1), POLL_MS)
    }
    void poll(1)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [connecting, router])

  if (online) {
    return (
      <div>
        <p className="flex items-center gap-3 text-2xl font-extrabold"><CircleCheck aria-hidden className="size-8 text-brand-strong" /> Conectado</p>
        {phone && <p className="mt-2 text-lg">{formatBrazilianPhoneInput(phone)}</p>}
        <div className="mt-5 flex flex-wrap gap-x-6">
          <button
            type="button"
            disabled={checking}
            className="min-h-11 font-bold underline underline-offset-4"
            onClick={() => check(async () => {
              const view = await checkWhatsapp(false)
              setError(view.ok ? null : view.error)
              router.refresh()
            })}
          >
            {checking ? 'Conferindo…' : 'Conferir conexão'}
          </button>
          <ActionButton action={disconnectWhatsapp} confirm={{ title: 'Desconectar o WhatsApp?', description: 'Os clientes deixam de receber código até você conectar de novo.', confirm: 'Desconectar', danger: true }} className="min-h-11 font-bold text-destructive">Desconectar</ActionButton>
        </div>
        {error && <p role="alert" className="mt-2 font-semibold text-destructive">{error}</p>}
      </div>
    )
  }
  return (
    <div className="grid gap-6 sm:grid-cols-[1fr_auto]">
      <div>
        <p className="flex items-center gap-3 text-2xl font-extrabold"><Smartphone aria-hidden className="size-8" /> Conecte o número da loja</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5">
          <li>Abra o WhatsApp no celular da loja.</li>
          <li>Toque em <strong>Aparelhos conectados</strong> e depois em <strong>Conectar aparelho</strong>.</li>
          <li>Aponte a câmera para o QR code.</li>
        </ol>
        {!connecting && <button type="button" className={`${buttonClass} mt-5`} onClick={() => { setError(null); setConnecting(true) }}>Gerar QR code</button>}
        {connecting && <p role="status" className="mt-5 font-semibold">{qr ? 'Aguardando leitura. O código se renova sozinho.' : 'Gerando QR code…'}</p>}
        {error && <p role="alert" className="mt-3 font-semibold text-destructive">{error}</p>}
      </div>
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem temporária embutida
        <img src={qr} alt="QR code para conectar o WhatsApp" className="size-64 rounded-2xl border bg-white p-2" />
      )}
    </div>
  )
}
