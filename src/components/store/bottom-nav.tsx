'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { House, ReceiptText, ShoppingBag, UserRound } from 'lucide-react'
import { GoalBar } from './goal-bar'
import { useCart } from '@/lib/cart'
import { cn } from '@/lib/utils'
import { formatBRL } from '@/domain/money'

export interface CartPricing {
  /** Preço de cada produto e de cada adicional, por id. */
  prices: Record<string, number>
  options: Record<string, number>
  minimumCents: number
  freeFromCents: number | null
}

export function BottomNav({ slug, prices, options, minimumCents, freeFromCents }: { slug: string } & CartPricing) {
  const pathname = usePathname()
  const { items } = useCart(slug)
  // Na sacola e na página do produto, o rodapé é o próprio botão de enviar ou adicionar.
  if (pathname.endsWith('/sacola') || pathname.includes('/produto/')) return null
  const total = items.reduce((sum, i) => i.productId in prices ? sum + ((i.options ?? []).reduce((extra, id) => extra + (options[id] ?? 0), prices[i.productId])) * i.quantity : sum, 0)
  const count = items.filter((i) => i.productId in prices).reduce((sum, i) => sum + i.quantity, 0)
  const tab = 'grid size-12 place-items-center rounded-full focus-visible:outline-2 outline-white'
  const onOrders = pathname.includes('/pedido')
  const onAccount = pathname.endsWith('/conta')

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col items-center gap-2 px-4 [&>*]:pointer-events-auto">
    {!onOrders && !onAccount && <GoalBar subtotal={total} minimumCents={minimumCents} freeFromCents={freeFromCents} className="w-full max-w-80 shadow-xl shadow-black/20 motion-safe:animate-[subir_.5s_ease-out_both]" />}
    <nav aria-label="Principal" className="flex gap-1 rounded-full bg-brand-950 p-1.5 text-white shadow-xl shadow-black/25">
      <Link href="/" aria-label="Cardápio" className={cn(tab, !onOrders && !onAccount && 'bg-white text-ink')}>
        <House className="size-5" />
      </Link>
      <Link href="/pedidos" aria-label="Meus pedidos" className={cn(tab, onOrders && 'bg-white text-ink')}>
        <ReceiptText className="size-5" />
      </Link>
      <Link href="/conta" aria-label="Minha conta" className={cn(tab, onAccount && 'bg-white text-ink')}>
        <UserRound className="size-5" />
      </Link>
      <Link
        href="/sacola"
        data-sacola
        aria-label={count > 0 ? `Sacola, ${count} itens, ${formatBRL(total)}` : 'Sacola vazia'}
        className="flex h-12 items-center gap-2 rounded-full bg-primary px-5 font-semibold whitespace-nowrap text-primary-foreground outline-white focus-visible:outline-2"
      >
        <ShoppingBag className="size-5" />
        {count > 0 ? formatBRL(total) : 'Sacola'}
      </Link>
    </nav>
    </div>
  )
}
