'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export interface ConfirmOptions {
  title: string
  description: string
  confirm: string
  /** Vermelho, para o que não tem volta. */
  danger?: boolean
}
let ask: ((options: ConfirmOptions, answer: (yes: boolean) => void) => void) | null = null

/** Pergunta em janela do próprio painel, no lugar do aviso do navegador. */
export const confirmModal = (options: ConfirmOptions) =>
  new Promise<boolean>((resolve) => (ask ? ask(options, resolve) : resolve(false)))

/** Montado uma vez no painel. */
export function ConfirmHost() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const [open, setOpen] = useState(false)
  const answer = useRef<((yes: boolean) => void) | null>(null)
  useEffect(() => {
    ask = (next, resolve) => {
      answer.current?.(false)
      answer.current = resolve
      setOptions(next)
      setOpen(true)
    }
    return () => {
      ask = null
    }
  }, [])
  const close = (yes: boolean) => {
    setOpen(false)
    answer.current?.(yes)
    answer.current = null
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close(false)}>
      <DialogContent showCloseButton={false} className="gap-3 rounded-[28px] p-6 text-base sm:max-w-md">
        <DialogTitle className="text-2xl font-extrabold">{options?.title}</DialogTitle>
        <DialogDescription className="text-base">{options?.description}</DialogDescription>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => close(false)} className="h-12 rounded-full bg-muted px-6 font-bold outline-ring focus-visible:outline-2">Voltar</button>
          <button
            type="button"
            onClick={() => close(true)}
            className={cn('h-12 rounded-full px-6 font-bold outline-offset-2 focus-visible:outline-2', options?.danger ? 'bg-red-700 text-white outline-red-700' : 'bg-primary text-primary-foreground outline-ring')}
          >
            {options?.confirm}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
