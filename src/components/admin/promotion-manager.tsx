'use client'

import { useState } from 'react'
import { BadgePercent, Pencil, Plus, Trash2 } from 'lucide-react'
import { removePromotion, savePromotionForm, setPromotionActive } from '@/app/s/[slug]/painel/actions'
import { PickMany } from '@/components/pick-many'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatBRL, parseBRLInput } from '@/domain/money'
import { promotionPrice, type PromotionKind, type PromotionScope, type PromotionStatus } from '@/domain/promotions'
import { cn } from '@/lib/utils'
import { ActionButton } from './confirm-action'
import { DateField } from './date-field'
import { ActionForm, MoneyField, TextField } from './form'
import { PageHeader } from './page-header'
import { buttonClass } from './styles'
import { Toggle } from './toggle'

export interface PromotionRow {
  id: string
  name: string
  scope: PromotionScope
  kind: PromotionKind
  value: number
  startsOn: string
  endsOn: string | null
  active: boolean
  status: PromotionStatus
  targetIds: string[]
}
interface Option { id: string; name: string }
interface Props {
  promotions: PromotionRow[]
  products: (Option & { priceCents: number; categoryId: string })[]
  categories: Option[]
  today: string
}

const SCOPES: Record<PromotionScope, string> = { STORE: 'Toda a loja', CATEGORIES: 'Categorias', PRODUCTS: 'Produtos' }
const KINDS: Record<PromotionKind, string> = { PERCENT: '% de desconto', AMOUNT: 'R$ de desconto', PRICE: 'Preço fixo' }
const day = (iso: string) => iso.split('-').reverse().join('/')
const amount = (p: { kind: PromotionKind; value: number }) =>
  p.kind === 'PERCENT' ? `-${p.value}%` : p.kind === 'AMOUNT' ? `-${formatBRL(p.value)}` : formatBRL(p.value)
const iconButton = 'grid size-11 place-items-center rounded-full outline-ring hover:bg-brand-50 focus-visible:outline-2'

export function PromotionManager({ promotions, products, categories, today }: Props) {
  const [editing, setEditing] = useState<PromotionRow | 'new' | null>(null)
  const names = (p: PromotionRow) => {
    if (p.scope === 'STORE') return 'Toda a loja'
    const list = (p.scope === 'PRODUCTS' ? products : categories).filter((x) => p.targetIds.includes(x.id)).map((x) => x.name)
    if (list.length === 0) return 'Nenhum item: os escolhidos foram excluídos'
    return list.length > 3 ? `${list.slice(0, 3).join(', ')} e mais ${list.length - 3}` : list.join(', ')
  }
  return (
    <>
      <PageHeader title="Promoções" description="Se um produto cair em mais de uma, vale o menor preço. Elas não se somam.">
        <button type="button" onClick={() => setEditing('new')} className={buttonClass}><Plus aria-hidden className="mr-2 size-5" /> Nova promoção</button>
      </PageHeader>
      {promotions.length === 0 && (
        <div className="rounded-[28px] bg-brand-950 p-10 text-center text-white">
          <BadgePercent aria-hidden className="mx-auto size-12 text-brand-on-dark" />
          <h2 className="mt-4 text-3xl font-extrabold">Nenhuma promoção ainda</h2>
          <p className="mt-2 text-brand-100">Dê desconto na loja toda, em uma categoria ou só em alguns produtos.</p>
        </div>
      )}
      <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {promotions.map((p) => {
          const live = p.status === 'Ativa'
          return (
            <li key={p.id} className="flex flex-col overflow-hidden rounded-[28px] bg-white">
              <div className={cn('flex items-end justify-between gap-3 p-5', live ? 'bg-primary text-primary-foreground' : 'bg-brand-100 text-brand-950')}>
                <strong className="font-heading text-5xl leading-none font-extrabold tracking-tight">{amount(p)}</strong>
                <span className="font-bold">{p.status}</span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="text-xl font-extrabold">{p.name}</h2>
                <p className="mt-1">{names(p)}</p>
                <p className="mt-1 text-muted-foreground">{p.endsOn ? `De ${day(p.startsOn)} até ${day(p.endsOn)}` : `Desde ${day(p.startsOn)}, sem data para acabar`}</p>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <Toggle checked={p.active} label={`${p.name} ligada`} action={setPromotionActive.bind(null, p.id)} />
                  <span className="flex">
                    <button type="button" aria-label={`Editar ${p.name}`} onClick={() => setEditing(p)} className={iconButton}><Pencil className="size-5" /></button>
                    <ActionButton
                      action={removePromotion.bind(null, p.id)}
                      confirm={{ title: `Excluir ${p.name}?`, description: 'Os preços voltam ao normal na hora.', confirm: 'Excluir', danger: true }}
                      className={`${iconButton} text-destructive`}
                    >
                      <Trash2 aria-hidden className="size-5" /><span className="sr-only">Excluir {p.name}</span>
                    </ActionButton>
                  </span>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[28px] p-6 text-base sm:max-w-xl">
          <DialogTitle className="text-2xl font-extrabold">{editing === 'new' ? 'Nova promoção' : 'Editar promoção'}</DialogTitle>
          <DialogDescription className="sr-only">Desconto, alcance e período</DialogDescription>
          {editing && <Form promotion={editing === 'new' ? null : editing} {...{ products, categories, today }} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

function Form({ promotion, products, categories, today, onDone }: Omit<Props, 'promotions'> & { promotion: PromotionRow | null; onDone: () => void }) {
  const [scope, setScope] = useState<PromotionScope>(promotion?.scope ?? 'STORE')
  const [kind, setKind] = useState<PromotionKind>(promotion?.kind ?? 'PERCENT')
  const [value, setValue] = useState(promotion?.value ?? 0)
  const [selected, setSelected] = useState<readonly string[]>(promotion?.targetIds ?? [])
  const sample = products.find((p) => scope === 'STORE' || selected.includes(scope === 'PRODUCTS' ? p.id : p.categoryId))
  const result = sample && value > 0 ? promotionPrice({ kind, value }, sample.priceCents) : null
  return (
    <ActionForm
      submit={promotion ? 'Salvar promoção' : 'Criar promoção'}
      className="space-y-5"
      buttonClassName="w-full"
      action={async (form) => {
        const saved = await savePromotionForm(promotion?.id ?? null, form)
        if (saved.ok) onDone()
        return saved
      }}
    >
      <TextField label="Nome" name="name" required maxLength={60} placeholder="Semana do cliente" defaultValue={promotion?.name} hint="Só aparece no painel." />
      <Choices
        legend="Onde vale" name="scope" value={scope} options={SCOPES}
        onChange={(next) => {
          setScope(next)
          setSelected([])
          if (next !== 'PRODUCTS' && kind === 'PRICE') setKind('PERCENT')
        }}
      />
      {scope !== 'STORE' && (
        <PickMany
          key={scope} label={`${SCOPES[scope]} na promoção`} name="target" values={selected} onChange={setSelected}
          placeholder={scope === 'PRODUCTS' ? 'Buscar produto pelo nome' : 'Buscar categoria pelo nome'}
          options={scope === 'PRODUCTS'
            ? products.map((p) => ({ value: p.id, label: p.name, detail: formatBRL(p.priceCents) }))
            : categories.map((c) => ({ value: c.id, label: c.name }))}
        />
      )}
      <Choices
        legend="Desconto" name="kind" value={kind}
        options={scope === 'PRODUCTS' ? KINDS : { PERCENT: KINDS.PERCENT, AMOUNT: KINDS.AMOUNT }}
        onChange={(next) => { setKind(next); setValue(0) }}
      />
      <div onChange={(event) => {
        const input = event.target as HTMLInputElement
        if (input.name === 'percent') setValue(Number(input.value) || 0)
        if (input.name === 'amount') setValue(input.value ? (parseBRLInput(input.value) ?? 0) : 0)
      }}>
        {kind === 'PERCENT' ? (
          <TextField key="percent" label="Desconto (%)" name="percent" type="number" min={1} max={99} step={1} required defaultValue={promotion?.kind === 'PERCENT' ? promotion.value : ''} />
        ) : (
          <MoneyField key={kind} label={kind === 'PRICE' ? 'Preço na promoção (R$)' : 'Desconto (R$)'} name="amount" cents={promotion?.kind === kind ? promotion.value : null} />
        )}
      </div>
      {sample && result !== null && (
        <p role="status" className="rounded-2xl bg-brand-50 p-4">
          {result > 0 && result < sample.priceCents
            ? <>{sample.name}: de <s>{formatBRL(sample.priceCents)}</s> por <strong>{formatBRL(result)}</strong></>
            : <>{sample.name} custa {formatBRL(sample.priceCents)}: esse valor não gera desconto.</>}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField label="Começa em" name="startsOn" today={today} defaultValue={promotion?.startsOn ?? today} />
        <DateField label="Termina em" name="endsOn" today={today} defaultValue={promotion?.endsOn ?? ''} clearable="Sem data para acabar" />
      </div>
    </ActionForm>
  )
}

function Choices<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T; options: Partial<Record<T, string>>; onChange: (value: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-brand-50 p-1">
        {(Object.entries(options) as [T, string][]).map(([key, label]) => (
          <label key={key} className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-2 text-center leading-tight font-semibold outline-offset-2 outline-ring has-checked:bg-white has-checked:shadow-sm has-focus-visible:outline-2">
            <input type="radio" name={name} value={key} checked={value === key} onChange={() => onChange(key)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
