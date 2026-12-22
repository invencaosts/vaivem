'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { removeCategory, reorderCategory, saveCategory, setCategoryActive, type ActionResult } from '@/app/s/[slug]/painel/actions'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ProductImage } from '@/components/store/product-image'
import { ConfirmDelete } from './confirm'
import { ActionForm, CheckField, TextField } from './form'
import { SelectField } from './select-field'
import { buttonClass } from './styles'
import { PageHeader } from './page-header'
import { Toggle } from './toggle'

export interface CategoryRow { id: string; name: string; active: boolean; total: number; images: (string | null)[] }

const iconButton = 'grid size-11 place-items-center rounded-full outline-ring hover:bg-brand-50 focus-visible:outline-2 disabled:opacity-30'

export function CategoryList({ categories }: { categories: CategoryRow[] }) {
  const [editing, setEditing] = useState<CategoryRow | 'new' | null>(null)
  const [pending, start] = useTransition()
  const current = editing === 'new' ? null : editing
  const move = (id: string, direction: 'up' | 'down') =>
    start(async () => {
      const result = await reorderCategory(id, direction)
      if (!result.ok) toast.error(result.error)
    })
  async function save(form: FormData): Promise<ActionResult> {
    const result = await saveCategory(form)
    if (result.ok) setEditing(null)
    return result
  }

  return (
    <>
      <PageHeader title="Categorias" description="A ordem daqui é a ordem do cardápio.">
        <button type="button" onClick={() => setEditing('new')} className={buttonClass}>
          <Plus aria-hidden className="mr-2 size-5" /> Nova categoria
        </button>
      </PageHeader>

      {categories.length === 0 && (
        <div className="rounded-[28px] bg-brand-950 p-10 text-center text-white">
          <h2 className="text-3xl font-extrabold">Seu cardápio começa por aqui</h2>
          <p className="mt-2 text-brand-100">Crie a primeira categoria, como Pratos, Bebidas ou Limpeza.</p>
        </div>
      )}
      <ol className="space-y-3">
        {categories.map((category, index) => (
          <li key={category.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[24px] bg-white p-3 pr-4">
            <div className="flex">
              <button type="button" aria-label={`Subir ${category.name}`} disabled={pending || index === 0} onClick={() => move(category.id, 'up')} className={iconButton}><ArrowUp className="size-5" /></button>
              <button type="button" aria-label={`Descer ${category.name}`} disabled={pending || index === categories.length - 1} onClick={() => move(category.id, 'down')} className={iconButton}><ArrowDown className="size-5" /></button>
            </div>
            <div className="min-w-40 flex-1">
              <h2 className="text-xl leading-tight font-extrabold">{category.name}</h2>
              <Link href={`/painel/produtos?categoria=${category.id}`} className="text-muted-foreground underline-offset-4 hover:underline">
                {category.total === 0 ? 'Sem produtos' : category.total === 1 ? '1 produto' : `${category.total} produtos`}
              </Link>
            </div>
            <div aria-hidden className="hidden -space-x-3 md:flex">
              {category.images.map((src, i) => (
                <ProductImage key={i} src={src} alt="" sizes="56px" className="size-14 rounded-2xl border-3 border-white" />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Toggle checked={category.active} label={`${category.name} visível na loja`} action={setCategoryActive.bind(null, category.id)} />
              <button type="button" aria-label={`Editar ${category.name}`} onClick={() => setEditing(category)} className={`${iconButton} ml-2`}><Pencil className="size-5" /></button>
              <ConfirmDelete
                title={`Excluir ${category.name}?`}
                description={category.total > 0 ? 'Os produtos não são apagados: escolha a categoria que vai recebê-los.' : 'A categoria está vazia. Não dá para desfazer.'}
                trigger={<Trash2 className="size-5" />}
                triggerLabel={`Excluir ${category.name}`}
                triggerClassName={`${iconButton} text-destructive`}
                action={removeCategory.bind(null, category.id)}
              >
                {category.total > 0 && (
                  <SelectField
                    label="Mover produtos para" name="moveTo" className="mt-2"
                    defaultValue={categories.find((c) => c.id !== category.id)?.id}
                    options={categories.filter((c) => c.id !== category.id).map((c) => ({ value: c.id, label: c.name }))}
                  />
                )}
              </ConfirmDelete>
            </div>
          </li>
        ))}
      </ol>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="rounded-[28px] p-6 text-base sm:max-w-md">
          <DialogTitle className="text-2xl font-extrabold">{current ? 'Editar categoria' : 'Nova categoria'}</DialogTitle>
          <DialogDescription className="sr-only">Nome e visibilidade da categoria</DialogDescription>
          <ActionForm action={save} submit={current ? 'Salvar categoria' : 'Criar categoria'} className="grid gap-4">
            {current && <input type="hidden" name="id" value={current.id} />}
            <TextField label="Nome" name="name" defaultValue={current?.name} required maxLength={60} autoFocus />
            {current && <CheckField label="Visível na loja" name="active" defaultChecked={current.active} />}
          </ActionForm>
        </DialogContent>
      </Dialog>
    </>
  )
}
