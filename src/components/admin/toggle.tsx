'use client'

import { useOptimistic, useTransition } from 'react'
import { toast } from 'sonner'
import type { ActionResult } from '@/app/s/[slug]/painel/actions'
import { Switch } from '@/components/ui/switch'

export function Toggle({
  checked,
  label,
  showLabel,
  action,
}: {
  checked: boolean
  label: string
  showLabel?: boolean
  action: (value: boolean) => Promise<ActionResult>
}) {
  const [value, setValue] = useOptimistic(checked)
  const [, start] = useTransition()
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
      <Switch
        aria-label={label}
        checked={value}
        onCheckedChange={(next) =>
          start(async () => {
            setValue(next)
            const result = await action(next)
            if (!result.ok) toast.error(result.error)
          })
        }
      />
      {showLabel && label}
    </label>
  )
}
