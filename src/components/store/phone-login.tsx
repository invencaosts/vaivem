'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { MessageCircle } from 'lucide-react'
import { confirmLoginCode, sendLoginCode } from '@/app/s/[slug]/actions'
import { Input } from '@/components/ui/input'
import { formatBrazilianPhoneInput, isValidBrazilianPhone } from '@/domain/input'

const input = 'h-13 rounded-2xl bg-background px-4 text-lg md:text-lg'
const button = 'h-13 w-full rounded-full bg-primary px-6 font-bold text-primary-foreground outline-offset-2 outline-ring focus-visible:outline-2 disabled:opacity-50'

/** Entrada por WhatsApp: número, confirmação de que é da pessoa e código. */
export function PhoneLogin({ slug, initialPhone = '', goTo, onDone }: { slug: string; initialPhone?: string; goTo?: string; onDone?: () => void }) {
  const router = useRouter()
  const [phone, setPhone] = useState(initialPhone)
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'phone' | 'confirm' | 'code'>(initialPhone ? 'confirm' : 'phone')
  const [wait, setWait] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  const run = (task: () => Promise<void>) => {
    if (pending) return
    setError(null)
    start(async () => {
      try {
        await task()
      } catch {
        setError('Sem conexão. Tente de novo.')
      }
    })
  }
  const send = () =>
    run(async () => {
      const result = await sendLoginCode(slug, phone)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setCode('')
      setStep('code')
      setWait(60)
    })
  const ask = () => {
    if (!isValidBrazilianPhone(phone)) return setError('Informe o WhatsApp com DDD.')
    setError(null)
    setStep('confirm')
  }
  const confirm = (value = code) =>
    run(async () => {
      const result = await confirmLoginCode(slug, phone, value)
      if (!result.ok) return setError(result.error)
      onDone?.()
      if (goTo) router.push(goTo)
      router.refresh()
    })
  const onEnter = (action: () => void) => (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    action()
  }

  return (
    <div className="space-y-3 rounded-3xl bg-brand-50 p-5">
      <p className="flex items-center gap-2 text-lg font-extrabold">
        <MessageCircle aria-hidden className="size-5" /> Entre com seu WhatsApp
      </p>
      {step === 'confirm' && (
        <>
          <p className="text-lg">
            Este número é realmente seu?
            <strong className="mt-1 block font-heading text-3xl font-extrabold tracking-tight">{phone}</strong>
          </p>
          <button type="button" disabled={pending} onClick={send} className={button}>{pending ? 'Enviando…' : 'Sim, enviar código'}</button>
          <button type="button" disabled={pending} onClick={() => { setStep('phone'); setError(null) }} className="h-12 w-full rounded-full bg-background font-bold outline-ring focus-visible:outline-2">Não, corrigir número</button>
        </>
      )}
      {step === 'code' && (
        <>
          <label className="block">
            <span className="mb-1.5 block">Digite o código de 6 números enviado para <strong>{phone}</strong></span>
            <Input
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              className={`${input} text-center text-2xl font-extrabold tracking-[0.3em] md:text-2xl`}
              onKeyDown={onEnter(() => confirm())}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, '').slice(0, 6)
                setCode(digits)
                if (digits.length === 6) confirm(digits)
              }}
            />
          </label>
          <button type="button" disabled={pending || code.length < 6} onClick={() => confirm()} className={button}>
            {pending ? 'Conferindo…' : 'Entrar'}
          </button>
          <div className="flex flex-wrap justify-between gap-x-4">
            <button type="button" disabled={pending || wait > 0} onClick={send} className="min-h-11 font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-60">
              {wait > 0 ? `Pedir outro em ${wait} s` : 'Pedir outro código'}
            </button>
            <button type="button" onClick={() => { setStep('phone'); setError(null) }} className="min-h-11 font-semibold underline underline-offset-4">
              Trocar número
            </button>
          </div>
        </>
      )}
      {step === 'phone' && (
        <>
          <label className="block">
            <span className="mb-1.5 block">WhatsApp com DDD</span>
            <Input
              id="campo-customerPhone"
              type="tel"
              autoComplete="tel-national"
              placeholder="(79) 99999-9999"
              aria-label="WhatsApp com DDD"
              value={phone}
              className={input}
              onKeyDown={onEnter(ask)}
              onChange={(event) => setPhone(formatBrazilianPhoneInput(event.target.value))}
            />
          </label>
          <button type="button" onClick={ask} className={button}>Continuar</button>
        </>
      )}
      {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}
    </div>
  )
}
