'use client'

import Link from 'next/link'
import { useState } from 'react'
import { removeProduct, saveProduct } from '@/app/s/[slug]/painel/actions'
import { PickMany } from '@/components/pick-many'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatBRL } from '@/domain/money'
import { ConfirmDelete } from './confirm'
import { ActionForm, CheckField, MoneyField, TextField } from './form'
import { ImageField } from './image-field'
import type { ProductRow } from './product-list'
import { SearchSelect } from '@/components/search-select'

interface Props {
  /** null fecha; 'new' cria. */
  editing: ProductRow | 'new' | null
  categories: { id: string; name: string }[]
  optionGroups: { id: string; name: string }[]
  category: string | null
  onClose: () => void
}

export function ProductDialog({ editing, categories, optionGroups, category, onClose }: Props) {
  const product = editing === 'new' ? null : editing
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[28px] p-6 text-base sm:max-w-3xl">
        <DialogTitle className="pr-8 text-2xl font-extrabold">{product?.name ?? 'Novo produto'}</DialogTitle>
        <DialogDescription className="sr-only">Foto, nome, preço e estoque do produto</DialogDescription>
        <ActionForm
          submit={product ? 'Salvar produto' : 'Criar produto'}
          className="mt-2 grid items-start gap-5 sm:grid-cols-[15rem_minmax(0,1fr)]"
          buttonClassName="sm:col-start-2"
          action={async (form) => {
            const result = await saveProduct(product?.id ?? null, form)
            if (result.ok) onClose()
            return result
          }}
        >
          <div>
            <ImageField name="image" label="Foto" current={product?.imageUrl ?? null} className="aspect-[4/3] sm:aspect-square" />
            <p className="mt-2 text-sm text-muted-foreground">JPG, PNG ou WebP, até 8 MB.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Nome" name="name" defaultValue={product?.name} required maxLength={120} className="sm:col-span-2" />
            <TextField label="Descrição" name="description" defaultValue={product?.description ?? ''} maxLength={500} className="sm:col-span-2" />
            <SearchSelect
              label="Categoria" name="categoryId" className="sm:col-span-2"
              defaultValue={product?.categoryId ?? category ?? categories[0]?.id}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <MoneyField label="Preço (R$)" name="price" cents={product?.priceCents} />
            <TextField label="Estoque" name="stock" type="number" min={0} defaultValue={product?.stock ?? ''} hint="Vazio: não controla." />
            <GroupPicker groups={optionGroups} initial={product?.groupIds ?? []} />
            <div className="sm:col-span-2"><CheckField label="Mostrar no cardápio" name="active" defaultChecked={product?.active ?? true} /></div>
            <p className="text-muted-foreground sm:col-span-2">
              {product?.promoCents != null && <>Em promoção por <strong>{formatBRL(product.promoCents)}</strong>. </>}
              <Link href="/painel/promocoes" className="font-semibold underline underline-offset-4">Gerenciar promoções</Link>
            </p>
          </div>
        </ActionForm>
        {product && (
          <ConfirmDelete
            title={`Excluir ${product.name}?`}
            description="O produto some do cardápio e do painel. Não dá para desfazer."
            trigger="Excluir produto"
            triggerClassName="h-12 justify-self-start rounded-full px-5 font-bold text-destructive outline-ring focus-visible:outline-2"
            action={async () => {
              const result = await removeProduct(product.id)
              if (result.ok) onClose()
              return result
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function GroupPicker({ groups, initial }: { groups: { id: string; name: string }[]; initial: string[] }) {
  const [values, setValues] = useState(initial)
  if (groups.length === 0) {
    return (
      <p className="text-muted-foreground sm:col-span-2">
        Tem tamanho, borda ou extras? <Link href="/painel/adicionais" className="font-semibold underline underline-offset-4">Criar adicionais</Link>
      </p>
    )
  }
  return (
    <PickMany
      label="Adicionais" name="optionGroup" className="sm:col-span-2" placeholder="Nenhum"
      values={values} onChange={setValues} options={groups.map((g) => ({ value: g.id, label: g.name }))}
    />
  )
}
