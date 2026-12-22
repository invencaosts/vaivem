'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { ActionResult } from '@/app/s/[slug]/painel/actions'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

/** Janela de confirmação para o que não dá para desfazer. */
export function ConfirmDelete({
  title,
  description,
  confirm = 'Excluir',
  trigger,
  triggerLabel,
  triggerClassName,
  action,
  children,
  goTo,
}: {
  title: string
  description: string
  confirm?: string
  trigger: ReactNode
  triggerLabel?: string
  triggerClassName?: string
  action: (form: FormData) => Promise<ActionResult>
  children?: ReactNode
  goTo?: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); setError(null) }}>
      <DialogTrigger aria-label={triggerLabel} className={triggerClassName}>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={false} className="gap-3 rounded-[28px] p-6 text-base sm:max-w-md">
        <DialogTitle className="text-2xl font-extrabold">{title}</DialogTitle>
        <DialogDescription className="text-base">{description}</DialogDescription>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            start(async () => {
              const result = await action(data)
              if (!result.ok) return setError(result.error)
              setOpen(false)
              if (result.message) toast.success(result.message)
              if (goTo) router.push(goTo)
            })
          }}
        >
          {children}
          {error && <p role="alert" className="mt-3 font-semibold text-destructive">{error}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="h-12 rounded-full bg-muted px-6 font-bold outline-ring focus-visible:outline-2">Voltar</button>
            <button type="submit" disabled={pending} className="h-12 rounded-full bg-red-700 px-6 font-bold text-white outline-offset-2 outline-red-700 focus-visible:outline-2 disabled:opacity-50">{confirm}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
