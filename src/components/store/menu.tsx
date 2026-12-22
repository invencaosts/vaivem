'use client'

import { useEffect, useState } from 'react'
import { Minus, Plus, Search, X } from 'lucide-react'
import { formatBRL } from '@/domain/money'
import { useCart } from '@/lib/cart'
import { flyToBag } from '@/lib/fly'
import { openProduct } from '@/lib/open-product'
import { cn } from '@/lib/utils'
import type { MenuCategory, MenuProduct } from '@/server/storefront'
import { ProductImage } from './product-image'
import { ProductLink } from './product-link'
import { ProductSheet } from './product-sheet'

const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function Menu({ slug, categories, popularIds }: { slug: string; categories: MenuCategory[]; popularIds: string[] }) {
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<string | null>(categories[0]?.slug ?? null)
  const wanted = normalize(query.trim())
  const visible = categories
    .map((c) => ({
      ...c,
      products: c.products.filter((p) => normalize(`${p.name} ${p.description ?? ''}`).includes(wanted)),
    }))
    .filter((c) => c.products.length > 0)
  const all = categories.flatMap((c) => c.products)
  const offers = all.filter((p) => p.oldPriceCents !== null && p.stock !== 0)
  const popular = popularIds.flatMap((id) => all.find((p) => p.id === id && p.stock !== 0) ?? [])
  // Com cardápio curto, o destaque só repetiria a lista logo abaixo.
  const showPopular = popular.length >= 3 && all.length >= 6

  const sections = visible.map((c) => c.slug).join(' ')
  useEffect(() => {
    // Marca a categoria que está passando logo abaixo da barra fixa.
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && setCurrent(entry.target.id)),
      { rootMargin: '-140px 0px -70% 0px' }
    )
    for (const id of sections.split(' ')) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [sections])

  return (
    <div id="cardapio" className="scroll-mt-2">
      <ProductSheet slug={slug} products={all} />
      {!wanted && offers.length > 0 && (
        <section aria-label="Promoções" className="mx-auto max-w-7xl px-4 pt-6 md:px-6">
          <ul className={cn('grid gap-4', offers.length > 1 && 'md:grid-cols-2')}>
            {offers.slice(0, 2).map((p) => <Offer key={p.id} slug={slug} product={p} wide={offers.length === 1} />)}
          </ul>
        </section>
      )}

      {!wanted && showPopular && (
        <section className="mx-auto max-w-7xl pt-10">
          <h2 className="px-4 text-3xl font-extrabold tracking-tight md:px-6 md:text-4xl">Os mais pedidos</h2>
          <ol className="mt-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto scrollbar-none px-4 md:scroll-px-6 md:px-6 lg:grid lg:grid-cols-5">
            {popular.map((p, index) => (
              <li key={p.id} className="group relative isolate aspect-[3/4] w-52 shrink-0 snap-start overflow-hidden rounded-[28px] bg-brand-950 text-white lg:w-auto">
                <ProductImage src={p.imageUrl} alt="" sizes="260px" className="absolute inset-0 -z-20 bg-brand-900 transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
                <span className="absolute inset-0 -z-10 bg-linear-to-t from-brand-950 via-brand-950/45 to-transparent" />
                <span aria-hidden className="absolute top-3 left-3 grid size-10 place-items-center rounded-full bg-primary font-heading text-lg font-extrabold text-primary-foreground">{index + 1}</span>
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <h3 className="text-xl leading-tight font-extrabold">
                      <ProductLink slug={p.slug} className="outline-white after:absolute after:inset-0 after:rounded-[28px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-4">{p.name}</ProductLink>
                    </h3>
                    <span className="font-semibold">{formatBRL(p.priceCents)}</span>
                  </div>
                </div>
                <AddButton slug={slug} product={p} className="absolute top-3 right-3" />
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-label="Cardápio" className="pt-6">
        <div className="sticky top-0 z-30 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 md:flex-row-reverse md:items-center md:justify-between md:px-6">
            <label className="flex h-12 items-center gap-2 rounded-full bg-brand-50 px-5 focus-within:ring-2 focus-within:ring-ring md:w-80">
              <Search aria-hidden className="size-5 shrink-0 text-brand-strong" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar no cardápio"
                aria-label="Buscar no cardápio"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button type="button" aria-label="Limpar busca" onClick={() => setQuery('')} className="-mr-3 grid size-11 place-items-center">
                  <X className="size-4" />
                </button>
              )}
            </label>
            <nav aria-label="Categorias" className="-mx-4 flex gap-1 overflow-x-auto scrollbar-none px-4 md:mx-0 md:px-0">
              {visible.map((c) => (
                <a
                  key={c.id}
                  href={`#${c.slug}`}
                  aria-current={current === c.slug ? 'true' : undefined}
                  className={cn(
                    'flex h-11 items-center rounded-full px-5 font-bold whitespace-nowrap outline-ring transition-colors focus-visible:outline-2',
                    current === c.slug ? 'bg-brand-950 text-white' : 'hover:bg-brand-50'
                  )}
                >
                  {c.name}
                </a>
              ))}
            </nav>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-16 md:px-6">
          {visible.length === 0 && (
            <p className="py-16 text-center text-muted-foreground">
              {query ? `Nada encontrado para “${query}”.` : 'O cardápio ainda está vazio.'}
            </p>
          )}
          {visible.map((c) => (
            <section key={c.id} id={c.slug} className="scroll-mt-28 pt-8 md:scroll-mt-16">
              <h2 className="mb-4 text-3xl font-extrabold tracking-tight md:text-4xl">{c.name}</h2>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4">
                {c.products.map((p, index) => <ProductCard key={p.id} slug={slug} product={p} wide={wideClass(index, c.products.length)} />)}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </div>
  )
}

/** Alarga os primeiros da categoria para a grade (2, 3 ou 4 colunas) fechar sem buraco. */
const wideClass = (index: number, total: number) =>
  cn(
    total === 1 && 'md:col-span-2 md:[&_[data-foto]]:aspect-[2.06]',
    index === 0 && total % 2 === 1 && 'max-md:col-span-2 max-md:[&_[data-foto]]:aspect-[2.05]',
    index === 0 && total % 3 === 2 && 'md:max-lg:col-span-2 md:max-lg:[&_[data-foto]]:aspect-[2.06]',
    index < (4 - (total % 4)) % 4 && total % 4 > 1 && 'lg:col-span-2 lg:[&_[data-foto]]:aspect-[2.07]'
  )

const discount = (p: MenuProduct) =>
  p.oldPriceCents ? Math.round((1 - p.priceCents / p.oldPriceCents) * 100) : 0

/** Começa só com "+"; depois do primeiro item vira menos, quantidade e mais. Com adicionais, o "+" abre as escolhas. */
function AddButton({ slug, product, className }: { slug: string; product: MenuProduct; className?: string }) {
  const cart = useCart(slug)
  const count = cart.countOf(product.id)
  const button = 'grid size-12 shrink-0 place-items-center rounded-full outline-current -outline-offset-4 transition-transform focus-visible:outline-2 active:scale-90 disabled:opacity-40'
  return (
    <div className={cn('relative z-10 flex shrink-0 items-center rounded-full bg-primary text-primary-foreground', className)}>
      {count > 0 && (
        <>
          <button type="button" aria-label={`Tirar um ${product.name}`} onClick={() => cart.removeOne(product.id)} className={button}><Minus className="size-5" /></button>
          <strong aria-live="polite" aria-label={`${count} na sacola`} className="min-w-5 text-center text-lg">{count}</strong>
        </>
      )}
      <button
        type="button"
        aria-label={count > 0 ? `Mais um ${product.name}` : `Adicionar ${product.name}`}
        disabled={count >= Math.min(99, product.stock ?? 99)}
        onClick={(event) => {
          if (product.groups.length > 0) return openProduct(product.slug)
          cart.add(product.id)
          flyToBag(event.currentTarget.closest('li'))
        }}
        className={button}
      >
        <Plus className="size-6" />
      </button>
    </div>
  )
}

function Offer({ slug, product, wide }: { slug: string; product: MenuProduct; wide: boolean }) {
  return (
    <li className={cn('relative grid grid-cols-[1.15fr_1fr] overflow-hidden rounded-[28px] bg-primary text-primary-foreground', wide && 'md:grid-cols-2')}>
      <div className={cn('flex flex-col justify-center p-5 md:p-8', wide && 'md:py-12')}>
        <p className={cn('font-heading text-5xl leading-none font-extrabold tracking-tight', wide && 'md:text-8xl')}>-{discount(product)}%</p>
        <h2 className={cn('mt-3 text-xl leading-tight font-extrabold', wide && 'md:text-3xl')}>
          <ProductLink slug={product.slug} className="outline-current after:absolute after:inset-0 after:rounded-[28px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-4">{product.name}</ProductLink>
        </h2>
        <p className="mt-1"><s>{formatBRL(product.oldPriceCents ?? 0)}</s> <strong className="text-lg whitespace-nowrap">{formatBRL(product.priceCents)}</strong></p>
      </div>
      <div className="relative min-h-52">
        <ProductImage src={product.imageUrl} alt="" sizes="(min-width: 768px) 50vw, 45vw" className="absolute inset-0 rounded-l-[44px] bg-brand-100" />
        <AddButton slug={slug} product={product} className="absolute right-4 bottom-4 bg-white text-ink" />
      </div>
    </li>
  )
}

function ProductCard({ slug, product, wide }: { slug: string; product: MenuProduct; wide: string }) {
  const soldOut = product.stock === 0
  return (
    <li className={cn('group surgir relative flex flex-col', wide)}>
      <div className="relative">
        <div className="overflow-hidden rounded-[26px]">
          <ProductImage
            photo
            src={product.imageUrl}
            alt=""
            sizes={wide ? '(min-width: 1024px) 620px, (min-width: 768px) 66vw, 100vw' : '(min-width: 1024px) 300px, (min-width: 768px) 33vw, 50vw'}
            className={cn('aspect-square bg-brand-50 transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none', soldOut && 'opacity-50 grayscale')}
          />
        </div>
        {product.oldPriceCents !== null && (
          <span className="absolute top-3 left-3 rounded-full bg-primary px-3 py-1 font-bold text-primary-foreground">-{discount(product)}%</span>
        )}
        {soldOut ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-white px-3 py-1 font-bold">Esgotado</span>
        ) : (
          <AddButton slug={slug} product={product} className="absolute right-2 bottom-2 ring-4 ring-white" />
        )}
      </div>
      <h3 className="mt-3 text-lg leading-tight font-bold">
        <ProductLink slug={product.slug} className="outline-ring after:absolute after:inset-0 after:rounded-[26px] focus-visible:after:outline-2">{product.name}</ProductLink>
      </h3>
      {product.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{product.description}</p>}
      <p className="mt-auto pt-1.5">
        <strong className="font-heading text-xl whitespace-nowrap">{formatBRL(product.priceCents)}</strong>{' '}
        {product.oldPriceCents !== null && <s className="text-sm text-muted-foreground">{formatBRL(product.oldPriceCents)}</s>}
      </p>
    </li>
  )
}
