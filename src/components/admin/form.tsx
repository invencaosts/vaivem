'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition, type ComponentProps, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { ActionResult } from '@/app/s/[slug]/painel/actions'
import { Input } from '@/components/ui/input'
import { formatAmount } from '@/domain/money'
import { cn } from '@/lib/utils'
import { buttonClass } from './styles'


/** Envia sem o reset automático do React: em caso de erro, o que foi digitado continua lá. */
export function ActionForm({
  action,
  submit,
  children,
  className,
  buttonClassName,
  resetOnSuccess,
  goTo,
}: {
  action: (form: FormData) => Promise<ActionResult>
  submit: string
  children: ReactNode
  className?: string
  buttonClassName?: string
  resetOnSuccess?: boolean
  goTo?: string
}) {
  const router = useRouter()
  const ref = useRef<HTMLFormElement>(null)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        if (pending) return
        const data = new FormData(event.currentTarget)
        setError(null)
        start(async () => {
          const result = await action(data)
          if (!result) return
          if (!result.ok) return setError(result.error)
          if (result.message) toast.success(result.message)
          if (resetOnSuccess) ref.current?.reset()
          if (goTo) router.push(goTo)
        })
      }}
    >
      {children}
      {error && <p role="alert" className="col-span-full font-semibold text-destructive">{error}</p>}
      <button type="submit" disabled={pending} className={cn(buttonClass, buttonClassName)}>
        {pending ? 'Aguarde…' : submit}
      </button>
    </form>
  )
}

export function TextField({
  label,
  hint,
  className,
  ...props
}: { label: string; hint?: string } & ComponentProps<'input'>) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <Input className="h-12 rounded-xl bg-background px-4 text-base md:text-base" {...props} />
      {hint && <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>}
    </label>
  )
}

export function MoneyField({
  cents,
  ...props
}: { label: string; name: string; cents?: number | null; hint?: string; className?: string }) {
  return (
    <TextField
      {...props}
      inputMode="numeric"
      placeholder="0,00"
      defaultValue={cents ? formatAmount(cents) : ''}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(0, 9)
        event.target.value = Number(digits) ? formatAmount(Number(digits)) : ''
      }}
    />
  )
}

export function CheckField({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-input px-4 font-semibold has-checked:border-brand-strong has-checked:bg-brand-50">
      <input type="checkbox" className="size-5 accent-brand-strong" {...props} />
      {label}
    </label>
  )
}
