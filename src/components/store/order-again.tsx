'use client'

import { useRouter } from 'next/navigation'
import { RotateCcw } from 'lucide-react'
import { formatBRL } from '@/domain/money'
import { resolveOptions, unitPrice } from '@/domain/options'
import { useCart, useRecentOrders, type RecentOrder } from '@/lib/cart'
import type { MenuProduct } from '@/server/storefront'
import { ProductImage } from './product-image'

const valid = (product: MenuProduct, options: string[]) => {
  try {
    resolveOptions(product.groups, options)
    return true
  } catch {
    return false
  }
}

/** Para quem já comprou: o último pedido inteiro em um toque. */
export function OrderAgain({ slug, products, history, firstName }: { slug: string; products: MenuProduct[]; history: RecentOrder[]; firstName: string | null }) {
  const router = useRouter()
  const cart = useCart(slug)
  const { orders } = useRecentOrders(slug)
  const last = [...history, ...orders].sort((a, b) => b.at.localeCompare(a.at))[0]
  if (!last || cart.items.length > 0) return null
  const lines = last.items.flatMap((item) => {
    const product = products.find((p) => p.id === item.productId)
    const options = item.options ?? []
    return product && (product.stock ?? 99) >= item.quantity && valid(product, options) ? [{ item, product, options }] : []
  })
  if (lines.length === 0) return null
  const total = lines.reduce((sum, { item, product, options }) => sum + unitPrice(product, options) * item.quantity, 0)
  return (
    <section aria-label="Pedir de novo" className="mx-auto max-w-7xl px-4 pt-6 md:px-6">
      <div className="flex flex-col gap-5 rounded-[32px] bg-brand-50 p-5 text-brand-950 motion-safe:animate-[subir_.6s_ease-out_both] md:flex-row md:items-center md:p-6">
        <div className="flex -space-x-5">
          {lines.slice(0, 3).map(({ product }, index) => (
            <ProductImage key={index} src={product.imageUrl} alt="" sizes="88px" className="size-20 rounded-full bg-brand-100 ring-4 ring-brand-50 md:size-22" />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-3xl leading-none font-extrabold tracking-tight">{firstName ? `Oi, ${firstName}! ` : ''}O de sempre?</h2>
          <p className="mt-2">{lines.map(({ item, product }) => `${item.quantity}x ${product.name}`).join(', ')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            cart.replace(lines.map(({ item, options }) => ({ ...item, options })))
            router.push('/sacola')
          }}
          className="flex h-14 items-center justify-center gap-3 rounded-full bg-primary px-7 text-lg font-bold whitespace-nowrap text-primary-foreground outline-offset-2 outline-ring transition-transform focus-visible:outline-2 active:scale-95"
        >
          <RotateCcw aria-hidden className="size-5" /> Pedir de novo {formatBRL(total)}
        </button>
      </div>
    </section>
  )
}
