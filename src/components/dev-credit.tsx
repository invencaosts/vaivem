import { DEVELOPER } from '@/lib/brand'
import { cn } from '@/lib/utils'

/** Assinatura de quem desenvolve. O símbolo mantém as cores originais da marca. */
export function DevCredit({ className }: { className?: string }) {
  return (
    <a
      href={DEVELOPER.url}
      target="_blank"
      rel="noopener"
      className={cn('group inline-flex min-h-11 items-center gap-2.5 rounded-lg text-sm outline-offset-2 outline-current focus-visible:outline-2', className)}
    >
      <svg viewBox="0 0 64 64" aria-hidden className="size-8 shrink-0">
        <rect width="64" height="64" fill="#0c0c0e" />
        <rect x="24" y="24" width="16" height="16" fill="#990000" />
        <path d="M32 24V14M32 50V40M24 32H14M50 32H40" stroke="#f3f1ec" strokeWidth="3.2" strokeLinecap="square" />
        <path d="M12 12h4v4h-4zM48 48h4v4h-4z" fill="#f3f1ec" />
      </svg>
      <span className="leading-tight">
        Desenvolvido por{' '}
        <strong className="block font-mono text-base underline-offset-4 group-hover:underline">&lt;{DEVELOPER.name} /&gt;</strong>
      </span>
    </a>
  )
}
