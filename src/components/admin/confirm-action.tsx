'use client'

import { useTransition, type ReactNode } from 'react'
import { toast } from 'sonner'
import { confirmModal, type ConfirmOptions } from './confirm-modal'
import type { ActionResult } from '@/app/s/[slug]/painel/actions'

/** Botão de ação única, com pergunta opcional antes. */
export function ActionButton({
  action,
  confirm,
  className,
  children,
}: {
  action: () => Promise<ActionResult>
  confirm?: ConfirmOptions
  className?: string
  children: ReactNode
}) {
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      disabled={pending}
      className={className}
      onClick={async () => {
        // Fora da transição: dentro dela a janela só apareceria depois de tudo terminar.
        if (confirm && !(await confirmModal(confirm))) return
        start(async () => {
          const result = await action()
          if (!result.ok) toast.error(result.error)
          else if (result.message) toast.success(result.message)
        })
      }}
    >
      {children}
    </button>
  )
}
