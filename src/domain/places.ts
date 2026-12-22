export interface Place {
  name: string
  kind: 'bairro' | 'povoado'
  latitude: number | null
  longitude: number | null
}
export interface CityMap {
  city: string
  state: string
  latitude: number
  longitude: number
  /** De onde vieram os nomes; o IBGE não traz a posição no mapa. */
  source: 'OpenStreetMap' | 'IBGE'
  /** Veio da fonte reserva: pode faltar bairro. */
  partial?: boolean
  places: Place[]
}

export interface OsmElement {
  type: string
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** O mesmo bairro costuma vir como ponto e como contorno: fica um só, e bairro vence povoado. */
export function placesFromOsm(elements: OsmElement[], city: string): Place[] {
  const found = new Map<string, Place>()
  for (const element of elements) {
    const name = element.tags?.name?.trim()
    const place = element.tags?.place ?? ''
    if (!name || name.length > 80 || plain(name) === plain(city)) continue
    const kind =
      ['suburb', 'neighbourhood', 'quarter'].includes(place) || element.tags?.boundary === 'administrative'
        ? 'bairro'
        : ['village', 'hamlet'].includes(place)
          ? 'povoado'
          : null
    if (!kind) continue
    const key = plain(name)
    const old = found.get(key)
    if (old && (old.kind === 'bairro' || kind === 'povoado')) continue
    found.set(key, {
      name,
      kind,
      latitude: element.lat ?? element.center?.lat ?? null,
      longitude: element.lon ?? element.center?.lon ?? null,
    })
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}
