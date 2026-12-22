'use client'

import { useState } from 'react'
import { ListPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { removeOptionGroup, saveOptionGroupForm } from '@/app/s/[slug]/painel/actions'
import { PickMany } from '@/components/pick-many'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatAmount, formatBRL } from '@/domain/money'
import { cn } from '@/lib/utils'
import type { OptionGroupRow } from '@/server/options'
import { ActionButton } from './confirm-action'
import { ActionForm, TextField } from './form'
import { PageHeader } from './page-header'
import { buttonClass } from './styles'

interface Product { id: string; name: string; priceCents: number }
const iconButton = 'grid size-11 shrink-0 place-items-center rounded-full outline-ring hover:bg-brand-50 focus-visible:outline-2'
const rule = ({ min, max }: { min: number; max: number }) =>
  min === 0 ? `Opcional, até ${max}` : min === max ? `Obrigatório, escolher ${min}` : `Obrigatório, de ${min} a ${max}`

export function OptionManager({ groups, products }: { groups: OptionGroupRow[]; products: Product[] }) {
  const [editing, setEditing] = useState<OptionGroupRow | 'new' | null>(null)
  return (
    <>
      <PageHeader title="Adicionais" description="Tamanho, ponto da carne, borda, extras. Um grupo serve para vários produtos.">
        <button type="button" onClick={() => setEditing('new')} className={buttonClass}><Plus aria-hidden className="mr-2 size-5" /> Novo grupo</button>
      </PageHeader>
      {groups.length === 0 && (
        <div className="rounded-[28px] bg-brand-950 p-10 text-center text-white">
          <ListPlus aria-hidden className="mx-auto size-12 text-brand-on-dark" />
          <h2 className="mt-4 text-3xl font-extrabold">Nenhum adicional ainda</h2>
          <p className="mt-2 text-brand-100">Crie um grupo, como “Ponto da carne”, e escolha em quais produtos ele aparece.</p>
        </div>
      )}
      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {groups.map((group) => {
          const used = products.filter((p) => group.productIds.includes(p.id)).map((p) => p.name)
          return (
            <li key={group.id} className="flex flex-col rounded-[28px] bg-white p-6">
              <h2 className="text-2xl leading-tight font-extrabold">{group.name}</h2>
              <p className={cn('mt-1 font-semibold', group.min > 0 ? 'text-brand-strong' : 'text-muted-foreground')}>{rule(group)}</p>
              <ul className="mt-4 divide-y">
                {group.options.map((o) => (
                  <li key={o.id} className={cn('flex justify-between gap-3 py-2', !o.active && 'text-muted-foreground line-through')}>
                    <span>{o.name}</span>
                    <span className="whitespace-nowrap">{o.priceCents > 0 ? `+ ${formatBRL(o.priceCents)}` : 'Sem custo'}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                <p className="text-sm text-muted-foreground">{used.length > 0 ? `Em ${used.slice(0, 3).join(', ')}${used.length > 3 ? ` e mais ${used.length - 3}` : ''}` : 'Em nenhum produto'}</p>
                <span className="flex">
                  <button type="button" aria-label={`Editar ${group.name}`} onClick={() => setEditing(group)} className={iconButton}><Pencil className="size-5" /></button>
                  <ActionButton
                    action={removeOptionGroup.bind(null, group.id)}
                    confirm={{ title: `Excluir ${group.name}?`, description: 'O grupo sai de todos os produtos. Pedidos já feitos não mudam.', confirm: 'Excluir', danger: true }}
                    className={`${iconButton} text-destructive`}
                  >
                    <Trash2 aria-hidden className="size-5" /><span className="sr-only">Excluir {group.name}</span>
                  </ActionButton>
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[28px] p-6 text-base sm:max-w-2xl">
          <DialogTitle className="text-2xl font-extrabold">{editing === 'new' ? 'Novo grupo de adicionais' : 'Editar grupo'}</DialogTitle>
          <DialogDescription className="sr-only">Nome, regras, opções e produtos do grupo</DialogDescription>
          {editing && <GroupForm group={editing === 'new' ? null : editing} products={products} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

interface Row { key: string; id: string | null; name: string; priceCents: number; active: boolean }
const emptyRow = (): Row => ({ key: Math.random().toString(36), id: null, name: '', priceCents: 0, active: true })

function GroupForm({ group, products, onDone }: { group: OptionGroupRow | null; products: Product[]; onDone: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => group?.options.map((o) => ({ ...o, key: o.id })) ?? [emptyRow(), emptyRow()])
  const [productIds, setProductIds] = useState<string[]>(group?.productIds ?? [])
  const change = (key: string, next: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...next } : r)))
  return (
    <ActionForm
      submit={group ? 'Salvar grupo' : 'Criar grupo'}
      className="space-y-5"
      buttonClassName="w-full"
      action={async (form) => {
        const result = await saveOptionGroupForm(group?.id ?? null, {
          name: String(form.get('name')),
          min: Number(form.get('min')),
          max: Number(form.get('max')),
          productIds,
          options: rows.filter((r) => r.id || r.name.trim()).map(({ id, name, priceCents, active }) => ({ id, name, priceCents, active })),
        })
        if (result.ok) onDone()
        return result
      }}
    >
      <TextField label="Nome do grupo" name="name" required maxLength={60} placeholder="Ponto da carne" defaultValue={group?.name} hint="O cliente vê este nome." />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Mínimo" name="min" type="number" min={0} max={20} required defaultValue={group?.min ?? 0} hint="0 deixa opcional." />
        <TextField label="Máximo" name="max" type="number" min={1} max={20} required defaultValue={group?.max ?? 1} hint="1 permite só uma opção." />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Opções</legend>
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li key={row.key} className="flex flex-wrap items-center gap-2 rounded-2xl bg-brand-50 p-2">
              <Input aria-label={`Nome da opção ${index + 1}`} placeholder="Ex.: Bacon" value={row.name} maxLength={60} onChange={(e) => change(row.key, { name: e.target.value })} className="h-12 min-w-40 flex-1 rounded-xl bg-white px-4 text-base md:text-base" />
              <label className="flex h-12 w-36 items-center gap-1.5 rounded-xl border border-input bg-white px-3 focus-within:ring-3 focus-within:ring-ring/50">
                <span aria-hidden className="whitespace-nowrap text-muted-foreground">+ R$</span>
                <input
                  aria-label={`Preço da opção ${index + 1}`} inputMode="numeric" placeholder="0,00" className="w-full min-w-0 bg-transparent outline-none"
                  value={row.priceCents ? formatAmount(row.priceCents) : ''}
                  onChange={(e) => change(row.key, { priceCents: Number(e.target.value.replace(/\D/g, '').slice(0, 7)) })}
                />
              </label>
              <button type="button" aria-pressed={!row.active} onClick={() => change(row.key, { active: !row.active })} className={cn('h-11 rounded-full px-4 text-sm font-bold outline-ring focus-visible:outline-2', row.active ? 'bg-white' : 'bg-destructive/10 text-destructive')}>
                {row.active ? 'Disponível' : 'Em falta'}
              </button>
              <button type="button" aria-label={`Tirar opção ${index + 1}`} disabled={rows.length === 1} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))} className={`${iconButton} disabled:opacity-30`}><Trash2 className="size-5" /></button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setRows((all) => [...all, emptyRow()])} className="mt-2 flex h-11 items-center gap-2 rounded-full px-4 font-bold text-brand-strong outline-ring hover:bg-brand-50 focus-visible:outline-2">
          <Plus aria-hidden className="size-5" /> Mais uma opção
        </button>
      </fieldset>
      <PickMany
        label="Aparece nos produtos" placeholder="Buscar produto pelo nome" values={productIds} onChange={setProductIds}
        options={products.map((p) => ({ value: p.id, label: p.name, detail: formatBRL(p.priceCents) }))}
      />
    </ActionForm>
  )
}
