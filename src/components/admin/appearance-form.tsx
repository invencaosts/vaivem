'use client'

import { useState, type CSSProperties } from 'react'
import { Check, House, Plus, ReceiptText, ShoppingBag } from 'lucide-react'
import { saveAppearance } from '@/app/s/[slug]/painel/actions'
import { buildPalette, themeVars } from '@/lib/color'
import { ColorPicker } from './color-picker'
import { ActionForm, TextField } from './form'
import { ImageField } from './image-field'

interface Props {
  store: { name: string; headline: string | null; tagline: string | null; addressLine: string | null; brandColor: string; coverUrl: string | null; logoUrl: string | null }
  product: { name: string; price: string; imageUrl: string | null } | null
}
const PRESETS = ['#d7263d', '#e8590c', '#f2b705', '#0f7a45', '#0b7285', '#1d4ed8', '#c2255c', '#5f3dc4', '#1f1f1f']
const panel = 'rounded-[28px] bg-white p-6'

export function AppearanceForm({ store, product }: Props) {
  const [color, setColor] = useState(store.brandColor)
  const [name, setName] = useState(store.name)
  const [headline, setHeadline] = useState(store.headline ?? '')
  const [tagline, setTagline] = useState(store.tagline ?? '')
  const [cover, setCover] = useState(store.coverUrl)
  const [logo, setLogo] = useState(store.logoUrl)
  const palette = buildPalette(color)

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <ActionForm action={saveAppearance} submit="Salvar e publicar" className="grid gap-4" buttonClassName="sm:justify-self-end">
        <section className={panel}>
          <h2 className="text-2xl font-extrabold">Cor da marca</h2>
          <p className="mt-1 text-muted-foreground">Escolha uma. Os tons claros e escuros da loja e do painel saem dela.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`Usar a cor ${preset}`}
                aria-pressed={color === preset}
                onClick={() => setColor(preset)}
                className="grid size-12 place-items-center rounded-full outline-offset-2 outline-ink focus-visible:outline-2 aria-pressed:outline-2"
                style={{ background: preset, color: buildPalette(preset).onPrimary }}
              >
                {color === preset && <Check className="size-5" />}
              </button>
            ))}
            <input type="hidden" name="brandColor" value={color} />
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div aria-hidden className="mt-5 flex h-14 overflow-hidden rounded-2xl">
            {Object.entries(palette.scale).map(([step, hex]) => <span key={step} className="flex-1" style={{ background: hex }} />)}
          </div>
        </section>
        <section className={`${panel} grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]`}>
          <h2 className="text-2xl font-extrabold sm:col-span-2">Imagens</h2>
          <ImageField name="logo" label="Logo" current={store.logoUrl} contain removable className="size-36" onPreview={setLogo} />
          <ImageField name="cover" label="Foto da capa" current={store.coverUrl} removable className="h-56 sm:h-36" onPreview={setCover} />
        </section>
        <section className={`${panel} grid gap-4`}>
          <h2 className="text-2xl font-extrabold">Textos</h2>
          <TextField label="Nome da loja" name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
          <TextField label="Chamada da capa" name="headline" value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={80} />
          <TextField label="Texto abaixo da chamada" name="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={160} />
          <TextField label="Endereço para retirada" name="addressLine" defaultValue={store.addressLine ?? ''} maxLength={200} />
        </section>
      </ActionForm>

      <aside aria-label="Prévia da loja" className="rounded-[28px] bg-brand-100 p-6 xl:sticky xl:top-7">
        <h2 className="text-2xl font-extrabold text-brand-950">Prévia ao vivo</h2>
        <div aria-hidden style={themeVars(color) as CSSProperties} className="mx-auto mt-4 max-w-72 overflow-hidden rounded-[36px] border-6 border-brand-950 bg-white text-ink">
          <div className="relative isolate flex h-72 flex-col justify-between overflow-hidden rounded-b-[26px] bg-brand-950 p-4 text-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- pode ser arquivo local ainda não enviado */}
            {cover && <img src={cover} alt="" className="absolute inset-0 -z-20 size-full object-cover" />}
            <span className="absolute inset-0 -z-10 bg-linear-to-t from-brand-950 via-brand-950/55 to-brand-950/10" />
            {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
            {logo ? <img src={logo} alt="" className="size-12 rounded-2xl bg-white object-contain p-1" /> : <strong className="font-heading text-lg">{name}</strong>}
            <div>
              <strong className="block font-heading text-3xl leading-none font-extrabold text-balance break-words">{headline || name}</strong>
              {tagline && <span className="mt-2 block text-sm">{tagline}</span>}
              <span className="mt-3 inline-block rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Ver cardápio</span>
            </div>
          </div>
          <div className="p-3 pb-4">
            {product && (
              <div className="flex items-center gap-3 rounded-2xl bg-brand-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- prévia pequena */}
                {product.imageUrl && <img src={product.imageUrl} alt="" className="size-14 rounded-xl object-cover" />}
                <span className="min-w-0 flex-1 text-sm leading-tight"><strong className="block truncate">{product.name}</strong>{product.price}</span>
                <span className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground"><Plus className="size-4" /></span>
              </div>
            )}
            <div className="mx-auto mt-3 flex w-fit gap-1 rounded-full bg-brand-950 p-1 text-white">
              <span className="grid size-9 place-items-center rounded-full bg-white text-ink"><House className="size-4" /></span>
              <span className="grid size-9 place-items-center"><ReceiptText className="size-4" /></span>
              <span className="flex items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-bold text-primary-foreground"><ShoppingBag className="size-4" /> Sacola</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
