'use client'

import type { ComponentProps } from 'react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

export const Popover = PopoverPrimitive.Root
export const PopoverTrigger = PopoverPrimitive.Trigger

export function PopoverContent({ className, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={8}
        collisionPadding={12}
        className={cn('z-50 rounded-3xl bg-popover p-4 text-base text-popover-foreground shadow-xl ring-1 ring-brand-950/10 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95', className)}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}
