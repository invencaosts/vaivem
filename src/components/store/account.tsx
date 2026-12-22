'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { saveCustomerProfile } from '@/app/s/[slug]/actions'
import { SearchSelect } from '@/components/search-select'
import { Input } from '@/components/ui/input'
import type { Address } from '@/domain/checkout'
import { formatCepInput } from '@/domain/input'
import { STATE_OPTIONS } from '@/domain/states'
import { searchCep } from '@/lib/cep'

const FIELDS = [
  ['zipCode', 'CEP', 'col-span-3'], ['number', 'Número', 'col-span-3'], ['street', 'Rua', 'col-span-6'],
  ['district', 'Bairro', 'col-span-6'], ['city', 'Cidade', 'col-span-4'], ['state', 'UF', 'col-span-2'],
  ['complement', 'Complemento (opcional)', 'col-span-6'], ['reference', 'Ponto de referência (opcional)', 'col-span-6'],
] as const
type Key = (typeof FIELDS)[number][0]

export function ProfileForm({ slug, name, address }: { slug: string; name: string | null; address: Address | null }) {
  const [values, setValues] = useState<Record<Key, string>>(() => ({
    zipCode: address ? formatCepInput(address.zipCode) : '', number: address?.number ?? '', street: address?.street ?? '',
    district: address?.district ?? '', city: address?.city ?? '', state: address?.state ?? '',
    complement: address?.complement ?? '', reference: address?.reference ?? '',
  }))
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const input = 'h-13 rounded-2xl bg-white px-4 text-base md:text-base'
  async function change(key: Key, value: string) {
    setValues((v) => ({ ...v, [key]: key === 'zipCode' ? formatCepInput(value) : value }))
    if (key !== 'zipCode' || value.replace(/\D/g, '').length !== 8) return
    const found = await searchCep(value)
    if (found) {
      setValues((v) => ({
        ...v, street: found.street || v.street, district: found.district || v.district, city: found.city || v.city, state: found.state || v.state,
      }))
    }
  }
  return (
    <form
      className="grid grid-cols-6 gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setError(null)
        start(async () => {
          const result = await saveCustomerProfile(slug, data).catch(() => ({ ok: false as const, error: 'Sem conexão. Tente de novo.' }))
          if (result.ok) toast.success(result.message)
          else setError(result.error)
        })
      }}
    >
      <label className="col-span-6">
        <span className="mb-1.5 block font-semibold">Seu nome</span>
        <Input name="name" autoComplete="name" required minLength={3} defaultValue={name ?? ''} className={input} />
      </label>
      <h2 className="col-span-6 mt-4 text-2xl font-extrabold">Endereço de entrega</h2>
      {FIELDS.map(([key, label, span]) => key === 'state' ? (
        <SearchSelect
          key={key} label="Estado" name="state" className={span} triggerClassName="h-13 rounded-2xl bg-white"
          value={values.state} onPick={(value) => void change('state', value)} placeholder="UF" searchPlaceholder="Nome ou sigla"
          options={STATE_OPTIONS} display={(option) => option.value}
        />
      ) : (
        <label key={key} className={span}>
          <span className="mb-1.5 block font-semibold">{label}</span>
          <Input
            name={key}
            value={values[key]}
            inputMode={key === 'zipCode' ? 'numeric' : undefined}
            maxLength={200}
            className={input}
            onChange={(event) => void change(key, event.target.value)}
          />
        </label>
      ))}
      {error && <p role="alert" className="col-span-6 font-semibold text-destructive">{error}</p>}
      <button disabled={pending} className="col-span-6 mt-2 h-14 rounded-full bg-primary px-6 text-lg font-bold text-primary-foreground outline-offset-2 outline-ring focus-visible:outline-2 disabled:opacity-50">
        {pending ? 'Salvando…' : 'Salvar cadastro'}
      </button>
    </form>
  )
}
