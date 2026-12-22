import Image from 'next/image'
import { cn } from '@/lib/utils'

export function StoreLogo({ name, src, className }: { name: string; src: string | null; className?: string }) {
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl font-heading text-base font-extrabold',
        src ? 'bg-white' : 'bg-primary text-primary-foreground',
        className
      )}
    >
      {src ? <Image src={src} alt="" fill sizes="96px" className="object-contain p-1" /> : initials}
    </span>
  )
}
