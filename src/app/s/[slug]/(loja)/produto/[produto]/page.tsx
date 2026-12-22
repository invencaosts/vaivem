import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { AddToCart } from '@/components/store/add-to-cart'
import { ProductImage } from '@/components/store/product-image'
import { formatBRL } from '@/domain/money'
import { getMenu, getStore } from '@/server/storefront'

type Props = PageProps<'/s/[slug]/produto/[produto]'>

async function load(params: Props['params']) {
  const { slug, produto } = await params
  const store = await getStore(slug)
  if (!store) return null
  const product = (await getMenu(store.id)).flatMap((c) => c.products).find((p) => p.slug === produto)
  return product ? { store, product } : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load(params))?.product.name }
}

export default async function ProductPage({ params }: Props) {
  const data = await load(params)
  if (!data) notFound()
  const { store, product } = data
  return (
    <main className="mx-auto w-full max-w-6xl md:grid md:grid-cols-2 md:items-center md:gap-10 md:p-6">
      <div className="relative">
        <ProductImage
          src={product.imageUrl}
          alt={product.name}
          priority
          sizes="(min-width: 768px) 50vw, 100vw"
          className="aspect-square rounded-b-[34px] md:rounded-[34px]"
        />
        <Link href="/" aria-label="Voltar ao cardápio" className="absolute top-4 left-4 grid size-12 place-items-center rounded-full bg-white text-ink shadow-md outline-ring focus-visible:outline-2">
          <ArrowLeft className="size-5" />
        </Link>
      </div>
      <div className="px-5 pt-5 md:p-0">
        <h1 className="text-4xl leading-none font-extrabold tracking-tight md:text-5xl">{product.name}</h1>
        {product.description && <p className="mt-3 text-lg text-muted-foreground">{product.description}</p>}
        <p className="mt-4 text-2xl font-extrabold">
          {formatBRL(product.priceCents)}{' '}
          {product.oldPriceCents !== null && (
            <s className="text-lg font-medium text-muted-foreground">{formatBRL(product.oldPriceCents)}</s>
          )}
        </p>
        <AddToCart slug={store.slug} product={product} />
      </div>
    </main>
  )
}
