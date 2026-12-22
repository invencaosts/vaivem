'use client'

import { useSearchParams } from 'next/navigation'
import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'
import { formatBRL } from '@/domain/money'
import { flyToBag } from '@/lib/fly'
import { closeProduct } from '@/lib/open-product'
import type { MenuProduct } from '@/server/storefront'
import { ProductImage } from './product-image'
import { ProductOptions } from './product-options'

/** Produto por cima do cardápio: sobe de baixo no celular, janela em duas colunas no computador. */
export function ProductSheet({ slug, products }: { slug: string; products: MenuProduct[] }) {
  const wanted = useSearchParams().get('item')
  const product = products.find((p) => p.slug === wanted)
  return (
    <Dialog.Root open={Boolean(product)} onOpenChange={(open) => !open && closeProduct()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-brand-950/70 backdrop-blur-sm data-open:animate-in data-open:fade-in-0" />
        {product && (
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[94dvh] overflow-y-auto overscroll-contain rounded-t-[34px] bg-white text-ink outline-none duration-300 data-open:animate-in data-open:slide-in-from-bottom md:inset-0 md:m-auto md:grid md:h-[min(88dvh,46rem)] md:max-w-5xl md:grid-cols-2 md:overflow-hidden md:rounded-[34px] md:data-open:slide-in-from-bottom-10 md:data-open:fade-in-0"
          >
            <div className="sticky top-0 z-20 h-0 md:absolute md:right-0">
              <Dialog.Close aria-label="Fechar" className="absolute top-4 right-4 grid size-12 place-items-center rounded-full bg-white text-ink shadow-md outline-ring focus-visible:outline-2">
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <div data-foto className="relative">
              <ProductImage src={product.imageUrl} alt="" sizes="(min-width: 768px) 32rem, 100vw" className="aspect-[5/4] bg-brand-50 md:aspect-auto md:h-full" />
            </div>
            <div className="relative -mt-8 rounded-t-[34px] bg-white px-5 pt-6 md:mt-0 md:overflow-y-auto md:overscroll-contain md:rounded-none md:pt-8">
              <Dialog.Title className="pr-14 text-4xl leading-none font-extrabold tracking-tight text-balance">{product.name}</Dialog.Title>
              {product.description && <p className="mt-3 text-lg text-muted-foreground">{product.description}</p>}
              <p className="mt-3 font-heading text-2xl font-extrabold">
                {formatBRL(product.priceCents)}{' '}
                {product.oldPriceCents !== null && <s className="font-sans text-lg font-medium text-muted-foreground">{formatBRL(product.oldPriceCents)}</s>}
              </p>
              <ProductOptions
                key={product.id} slug={slug} product={product} className="mt-6"
                onAdded={(form) => {
                  flyToBag(form.closest('[role=dialog]')?.querySelector('[data-foto]'))
                  closeProduct()
                }}
              />
            </div>
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  )
}
