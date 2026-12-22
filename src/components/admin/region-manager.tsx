'use client'

import { useCallback, useMemo, useState, useTransition } from 'react'
import { MapPinned, Search, Trash2 } from 'lucide-react'
import { addRegion, findCityPlaces, importRegions, removeAllRegions, removeRegion, saveRegionFees } from '@/app/s/[slug]/painel/actions'
import { STATE_OPTIONS } from '@/domain/states'
import { formatBRL, parseBRLInput } from '@/domain/money'
import type { CityMap } from '@/domain/places'
import { ActionButton } from './confirm-action'
import { ActionForm, CheckField, MoneyField, TextField } from './form'
import { SearchSelect } from '@/components/search-select'
import { buttonClass } from './styles'
import { RegionMap, type MapPoint } from './region-map'

export interface RegionRow {
  id: string
  name: string
  city: string
  state: string
  feeCents: number
  wholeCity: boolean
  latitude: number | null
  longitude: number | null
}

const card = 'rounded-[28px] bg-white p-5 md:p-6'
const chip = 'min-h-11 rounded-full bg-brand-50 px-4 font-semibold text-brand-950 hover:bg-brand-100'
const same = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0
const fee = (value: FormDataEntryValue | null) => (value ? (parseBRLInput(String(value)) ?? 0) : 0)

export function RegionManager({ regions, fixedFeeCents }: { regions: RegionRow[]; fixedFeeCents: number }) {
  const [map, setMap] = useState<CityMap | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [filter, setFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [searching, search] = useTransition()

  const candidates = useMemo(
    () => (map?.places ?? []).filter((p) => !regions.some((r) => same(r.name, p.name) && same(r.city, map!.city) && r.state === map!.state)),
    [map, regions]
  )
  const chosen = candidates.filter((p) => selected.has(p.name))
  const toggle = useCallback((name: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(name)) next.add(name)
      return next
    })
  }, [])
  const points = useMemo<MapPoint[]>(() => {
    const located = <T extends { latitude: number | null; longitude: number | null }>(p: T) => p.latitude !== null && p.longitude !== null
    const list = map
      ? candidates.map((p) => ({ ...p, key: p.name, on: selected.has(p.name) }))
      : regions.map((r) => ({ ...r, key: r.id, on: true }))
    return list.filter(located).map(({ key, name, latitude, longitude, on }) => ({ key, name, latitude: latitude!, longitude: longitude!, on }))
  }, [map, candidates, regions, selected])

  const lines = (kind: 'bairro' | 'povoado') =>
    candidates.filter((p) => p.kind === kind && p.name.toLowerCase().includes(filter.toLowerCase()))

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <section className={card}>
          <h2 className="text-2xl font-extrabold">Puxar bairros do mapa</h2>
          <form
            className="mt-4 grid grid-cols-[1fr_7rem] gap-3 sm:grid-cols-[1fr_7rem_auto]"
            onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              // Aceita "toda a Lagarto" do jeito que se fala.
              const city = String(data.get('city')).trim().replace(/^tod[ao]s?\s+(a\s+cidade\s+de\s+|a\s+|o\s+)?/i, '')
              setError(null)
              search(async () => {
                const result = await findCityPlaces(city, String(data.get('state')))
                if (!result.ok) return setError(result.error)
                setMap(result.map)
                setFilter('')
                setSelected(new Set(result.map.places.filter((p) => p.kind === 'bairro').map((p) => p.name)))
              })
            }}
          >
            <TextField label="Cidade" name="city" required maxLength={80} placeholder="Lagarto" defaultValue={regions[0]?.city} />
            <SearchSelect label="Estado" name="state" defaultValue={regions[0]?.state ?? 'SE'} searchPlaceholder="Nome ou sigla" options={STATE_OPTIONS} display={(option) => option.value} />
            <button disabled={searching} className={`${buttonClass} col-span-2 gap-2 self-end sm:col-span-1`}>
              <Search aria-hidden className="size-5" /> {searching ? 'Buscando…' : 'Buscar'}
            </button>
          </form>
          {searching && <p role="status" className="mt-3 text-muted-foreground">Consultando o mapa. A primeira busca de uma cidade pode levar até 20 segundos.</p>}
          {error && <p role="alert" className="mt-3 font-semibold text-destructive">{error}</p>}

          {map && candidates.length === 0 && (
            <p className="mt-5 rounded-2xl bg-brand-50 p-4">
              {map.places.length > 0 ? `Todos os bairros de ${map.city} já estão na sua lista.` : `O mapa não tem bairros de ${map.city}. Adicione à mão, mais abaixo.`}
            </p>
          )}
          {map && candidates.length > 0 && (
            <ActionForm
              className="mt-5 space-y-4 border-t pt-5"
              submit={chosen.length === 0 ? 'Adicionar' : `Adicionar ${chosen.length} ${chosen.length === 1 ? 'área' : 'áreas'}`}
              action={async (form) => {
                const feeCents = { bairro: fee(form.get('feeDistrict')), povoado: fee(form.get('feeVillage')) }
                const result = await importRegions({
                  city: map.city,
                  state: map.state,
                  wholeCityFeeCents: form.get('wholeCity') === 'on' ? Math.max(feeCents.bairro, feeCents.povoado) : null,
                  places: chosen.map(({ name, kind, latitude, longitude }) => ({ name, latitude, longitude, feeCents: feeCents[kind] })),
                })
                if (result.ok) setMap(null)
                return result
              }}
            >
              <p>
                <strong className="text-lg">{map.city} - {map.state}</strong>
                <span className="block text-muted-foreground">
                  {candidates.filter((p) => p.kind === 'bairro').length} bairros e {candidates.filter((p) => p.kind === 'povoado').length} povoados para adicionar. Fonte: {map.source}.
                  {(map.partial || map.source === 'IBGE') && ' O mapa completo não respondeu agora; pode faltar algum. Busque de novo mais tarde para conferir.'}
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={chip} onClick={() => setSelected(new Set(candidates.map((p) => p.name)))}>Marcar tudo</button>
                <button type="button" className={chip} onClick={() => setSelected(new Set(candidates.filter((p) => p.kind === 'bairro').map((p) => p.name)))}>Só bairros</button>
                <button type="button" className={chip} onClick={() => setSelected(new Set())}>Limpar</button>
              </div>
              <TextField label="Filtrar" type="search" value={filter} onChange={(event) => setFilter(event.target.value)} />
              <div className="max-h-80 space-y-4 overflow-y-auto rounded-2xl border p-3">
                {(['bairro', 'povoado'] as const).map((kind) => lines(kind).length > 0 && (
                  <fieldset key={kind}>
                    <legend className="mb-1 px-2 text-sm font-bold text-muted-foreground">{kind === 'bairro' ? 'Bairros' : 'Povoados'}</legend>
                    <div className="grid sm:grid-cols-2">
                      {lines(kind).map((place) => (
                        <label key={place.name} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-brand-50">
                          <input type="checkbox" className="size-5 shrink-0 accent-brand-strong" checked={selected.has(place.name)} onChange={() => toggle(place.name)} />
                          <span className="min-w-0 break-words">{place.name}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <MoneyField label="Taxa dos bairros (R$)" name="feeDistrict" cents={fixedFeeCents} />
                <MoneyField label="Taxa dos povoados (R$)" name="feeVillage" cents={fixedFeeCents} />
              </div>
              <CheckField name="wholeCity" label={`Atender toda ${map.city}, inclusive o que não está na lista (vale a maior taxa)`} />
            </ActionForm>
          )}
        </section>

        <section className={card}>
          <h2 className="text-2xl font-extrabold">Onde sua loja entrega</h2>
          {regions.length === 0 ? (
            <p className="mt-2 text-muted-foreground">
              Sem bairros na lista, a loja entrega em qualquer endereço por {formatBRL(fixedFeeCents)}.
            </p>
          ) : (
            <ActionForm key={regions.map((r) => r.id + r.feeCents).join()} action={saveRegionFees} submit="Salvar taxas" className="mt-4 space-y-4">
              <ul className="max-h-[32rem] divide-y overflow-y-auto">
                {regions.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 break-words">
                      <strong>{r.wholeCity ? `Toda ${r.city}` : r.name}</strong>
                      <span className="block text-sm text-muted-foreground">{r.wholeCity ? 'Bairros que não estão na lista' : `${r.city} - ${r.state}`}</span>
                    </span>
                    <span className="w-28 [&_span]:sr-only">
                      <MoneyField label={`Taxa de ${r.name}`} name={`fee-${r.id}`} cents={r.feeCents} />
                    </span>
                    <ActionButton action={removeRegion.bind(null, r.id)} className="grid size-11 shrink-0 place-items-center rounded-full text-destructive hover:bg-destructive/10">
                      <Trash2 aria-hidden className="size-5" /><span className="sr-only">Remover {r.name}</span>
                    </ActionButton>
                  </li>
                ))}
              </ul>
            </ActionForm>
          )}
          {regions.length > 1 && (
            <ActionButton action={removeAllRegions} confirm={{ title: 'Remover todos os bairros?', description: 'A loja passa a entregar em qualquer endereço, com a taxa fixa.', confirm: 'Remover todos', danger: true }} className="mt-2 min-h-11 font-semibold text-destructive">
              Remover todos
            </ActionButton>
          )}
          <details className="mt-4 border-t pt-2">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold">Adicionar um bairro à mão</summary>
            <ActionForm action={addRegion} submit="Adicionar bairro" resetOnSuccess className="mt-2 grid gap-3 sm:grid-cols-2" buttonClassName="sm:col-span-2">
              <TextField label="Bairro" name="name" required maxLength={80} />
              <TextField label="Cidade" name="city" required maxLength={80} defaultValue={regions[0]?.city} />
              <SearchSelect label="Estado" name="state" defaultValue={regions[0]?.state ?? 'SE'} searchPlaceholder="Nome ou sigla" options={STATE_OPTIONS} />
              <MoneyField label="Taxa (R$)" name="fee" />
            </ActionForm>
          </details>
        </section>
      </div>
      <div className="lg:sticky lg:top-6 lg:self-start">
        <RegionMap points={points} center={map && [map.latitude, map.longitude]} onToggle={map ? toggle : undefined} />
        <p className="mt-2 flex gap-2 px-2 text-muted-foreground">
          <MapPinned aria-hidden className="size-5 shrink-0" />
          {points.length === 0 ? 'Busque uma cidade para ver os bairros no mapa.' : map ? 'Toque nos pontos para marcar ou desmarcar.' : `${points.length} de ${regions.length} áreas com posição no mapa.`}
        </p>
      </div>
    </div>
  )
}
