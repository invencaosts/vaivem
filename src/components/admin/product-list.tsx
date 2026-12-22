'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { setProductActive } from '@/app/s/[slug]/painel/actions'
import { ProductImage } from '@/components/store/product-image'
import { formatBRL } from '@/domain/money'
import { cn } from '@/lib/utils'
import { PageHeader } from './page-header'
import { ProductDialog } from './product-dialog'
import { StockEntry } from './stock-entry'
import { buttonClass } from './styles'
import { Toggle } from './toggle'

export interface ProductRow {
  id: string; name: string; description: string | null; imageUrl: string | null; priceCents: number; promoCents: number | null
  stock: number | null; active: boolean; categoryId: string; groupIds: string[]
}
const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function ProductList({ products, categories, optionGroups, initialCategory, initialEditing }: { products: ProductRow[]; categories: { id: string; name: string }[]; optionGroups: { id: string; name: string }[]; initialCategory: string | null; initialEditing: string | null }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(initialCategory)
  const [editing, setEditing] = useState<ProductRow | 'new' | null>(products.find((p) => p.id === initialEditing) ?? null)
  const list = products.filter((p) => (!category || p.categoryId === category) && normalize(p.name).includes(normalize(query.trim())))
  const chip = (active: boolean) =>
    cn('h-11 rounded-full px-5 font-semibold whitespace-nowrap outline-offset-2 outline-ring focus-visible:outline-2', active ? 'bg-brand-950 text-white' : 'bg-white')
  return (
    <>
      <PageHeader title="Produtos" description={`${products.filter((p) => p.active).length} de ${products.length} no cardápio`}>
        {products.length > 0 && <StockEntry products={products} />}
        {categories.length > 0
          ? <button type="button" onClick={() => setEditing('new')} className={buttonClass}><Plus aria-hidden className="mr-2 size-5" /> Novo produto</button>
          : <Link href="/painel/categorias" className={buttonClass}>Criar categoria primeiro</Link>}
      </PageHeader>
      <ProductDialog editing={editing} categories={categories} optionGroups={optionGroups} category={category} onClose={() => setEditing(null)} />
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center">
        <label className="flex h-12 items-center gap-2 rounded-full bg-white px-5 focus-within:ring-2 focus-within:ring-ring md:w-72">
          <Search aria-hidden className="size-5 text-muted-foreground" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto" className="min-w-0 flex-1 bg-transparent outline-none" />
        </label>
        <div role="group" aria-label="Filtrar por categoria" className="-mx-4 flex gap-2 overflow-x-auto scrollbar-none px-4 py-1 md:mx-0 md:px-1">
          <button type="button" aria-pressed={!category} onClick={() => setCategory(null)} className={chip(!category)}>Todos</button>
          {categories.map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={chip(category === c.id)}>{c.name}</button>
          ))}
        </div>
      </div>
      {list.length === 0 && <p className="rounded-[28px] bg-white p-10 text-center text-muted-foreground">Nenhum produto encontrado.</p>}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 2xl:grid-cols-5">
        {list.map((product) => (
          <li key={product.id} className="relative flex flex-col rounded-[24px] bg-white p-2">
            <div className="relative">
              <ProductImage src={product.imageUrl} alt="" sizes="(min-width: 768px) 260px, 50vw" className={cn('aspect-[5/4] rounded-[18px]', !product.active && 'opacity-45 grayscale')} />
              <div className="absolute top-2 left-2 flex flex-col items-start gap-1 text-sm font-bold">
                {product.promoCents !== null && <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">Promoção</span>}
                {product.stock !== null && <span className="rounded-full bg-white px-2.5 py-1">{product.stock === 0 ? 'Esgotado' : `${product.stock} em estoque`}</span>}
              </div>
            </div>
            <div className="flex flex-1 flex-col px-2 pt-3 pb-1">
              <h2 className="leading-tight font-bold">
                <button type="button" onClick={() => setEditing(product)} className="text-left outline-ring after:absolute after:inset-0 after:rounded-[24px] focus-visible:after:outline-2">{product.name}</button>
              </h2>
              <p className="text-sm text-muted-foreground">{categories.find((c) => c.id === product.categoryId)?.name}</p>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <span className="leading-tight">
                  {product.promoCents !== null && <s className="block text-sm text-muted-foreground">{formatBRL(product.priceCents)}</s>}
                  <strong className="font-heading text-lg">{formatBRL(product.promoCents ?? product.priceCents)}</strong>
                </span>
                <span className="relative z-10"><Toggle checked={product.active} label={`${product.name} no cardápio`} action={setProductActive.bind(null, product.id)} /></span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
