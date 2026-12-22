'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { openProduct } from '@/lib/open-product'

/** Link de verdade (abre em outra aba, compartilha), mas o toque normal abre a janela sem sair do cardápio. */
export function ProductLink({ slug, className, children }: { slug: string; className?: string; children: ReactNode }) {
  return (
    <Link
      href={`/produto/${slug}`}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        openProduct(slug)
      }}
    >
      {children}
    </Link>
  )
}
