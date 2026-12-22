'use client'

import { useState } from 'react'
import { Minus, PackagePlus, Plus, X } from 'lucide-react'
import { addStockEntry } from '@/app/s/[slug]/painel/actions'
import { ProductImage } from '@/components/store/product-image'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ActionForm } from './form'
import type { ProductRow } from './product-list'
import { SearchSelect } from '@/components/search-select'

const step = 'grid size-11 place-items-center rounded-full outline-ring hover:bg-brand-100 focus-visible:outline-2 disabled:opacity-40'

/** Entrada de mercadoria em vários produtos de uma vez. */
export function StockEntry({ products }: { products: ProductRow[] }) {
  const [open, setOpen] = useState(false)
  const [lines, setLines] = useState<{ id: string; quantity: string }[]>([])
  const change = (id: string, quantity: string) => setLines((all) => all.map((l) => (l.id === id ? { id, quantity } : l)))
  const units = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0)
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) setLines([]) }}>
      <DialogTrigger className="inline-flex h-12 items-center rounded-full bg-white px-6 font-bold outline-offset-2 outline-ring hover:bg-brand-50 focus-visible:outline-2">
        <PackagePlus aria-hidden className="mr-2 size-5 text-brand-strong" /> Entrada de estoque
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[28px] p-6 text-base sm:max-w-xl">
        <DialogTitle className="text-2xl font-extrabold">Entrada de estoque</DialogTitle>
        <DialogDescription className="text-base">Escolha os produtos que chegaram. A quantidade é somada ao que já existe.</DialogDescription>
        <ActionForm
          submit={units > 0 ? `Dar entrada em ${units} ${units === 1 ? 'unidade' : 'unidades'}` : 'Dar entrada'}
          className="space-y-4"
          buttonClassName="w-full"
          action={async () => {
            const result = await addStockEntry(lines.map((l) => ({ productId: l.id, quantity: Number(l.quantity) })))
            if (result.ok) setOpen(false)
            return result
          }}
        >
          <SearchSelect
            label="Adicionar produto"
            placeholder="Buscar produto pelo nome"
            searchPlaceholder="Nome do produto"
            options={products
              .filter((p) => !lines.some((l) => l.id === p.id))
              .map((p) => ({ value: p.id, label: p.name, detail: p.stock === null ? 'Sem controle de estoque' : `${p.stock} em estoque` }))}
            onPick={(id) => setLines((all) => [...all, { id, quantity: '1' }])}
          />
          {lines.length === 0 && <p className="rounded-2xl bg-brand-50 p-5 text-center text-brand-950">Nenhum produto na entrada ainda.</p>}
          <ul className="space-y-2">
            {lines.map(({ id, quantity }) => {
              const product = products.find((p) => p.id === id)
              if (!product) return null
              const amount = Number(quantity) || 0
              return (
                <li key={id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-2.5">
                  <ProductImage src={product.imageUrl} alt="" sizes="48px" className="size-12 shrink-0 rounded-xl bg-brand-50" />
                  <span className="min-w-32 flex-1 leading-tight">
                    <strong>{product.name}</strong>
                    <span className="block text-sm text-muted-foreground">
                      {product.stock === null ? `Passa a controlar estoque: ${amount}` : `De ${product.stock} para ${product.stock + amount}`}
                    </span>
                  </span>
                  <span className="flex items-center rounded-full bg-brand-50">
                    <button type="button" aria-label={`Menos ${product.name}`} disabled={amount <= 1} onClick={() => change(id, String(amount - 1))} className={step}><Minus className="size-4" /></button>
                    <input
                      inputMode="numeric"
                      aria-label={`Quantidade de ${product.name}`}
                      value={quantity}
                      onChange={(event) => change(id, event.target.value.replace(/\D/g, '').slice(0, 6))}
                      onFocus={(event) => event.target.select()}
                      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                      className="h-11 w-14 bg-transparent text-center text-lg font-extrabold outline-none focus-visible:underline"
                    />
                    <button type="button" aria-label={`Mais ${product.name}`} onClick={() => change(id, String(amount + 1))} className={step}><Plus className="size-4" /></button>
                  </span>
                  <button type="button" aria-label={`Tirar ${product.name} da entrada`} onClick={() => setLines((all) => all.filter((l) => l.id !== id))} className={step}><X className="size-5" /></button>
                </li>
              )
            })}
          </ul>
        </ActionForm>
      </DialogContent>
    </Dialog>
  )
}
