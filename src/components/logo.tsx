import { BRAND } from '@/lib/brand'
import { cn } from '@/lib/utils'

/** Ida e volta: uma fita só que desce, sobe e desce. O V de "vai" dobra no V virado de "vem". */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn('size-9', className)}>
      <rect width="48" height="48" rx="14" className="fill-primary" />
      <g fill="none" className="stroke-primary-foreground" strokeWidth="7.4" strokeLinecap="round">
        <path d="M9.8 15.2 19 32.8M29 15.2l9.2 17.6" opacity=".55" />
        <path d="M19 32.8 29 15.2" />
      </g>
    </svg>
  )
}

export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 font-heading text-2xl font-extrabold tracking-[-0.045em]', className)}>
      <LogoMark className={markClassName} />
      {BRAND.toLowerCase()}
    </span>
  )
}
