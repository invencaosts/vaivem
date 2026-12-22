import 'server-only'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { cityMaps } from '@/db/schema'
import { DomainError } from '@/domain/errors'
import { placesFromOsm, type CityMap, type OsmElement } from '@/domain/places'
import { slugify } from '@/domain/slug'

// Só o nome da cidade sai daqui: nenhum dado da loja ou de cliente vai para estes serviços.
const HEADERS = { 'User-Agent': 'delivery-store-admin/1.0', 'Accept-Language': 'pt-BR' }
const OVERPASS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter']
const MAX_AGE = 60 * 86_400_000

async function getJson<T>(url: string, timeout: number): Promise<T> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeout), cache: 'no-store' })
  if (!response.ok) throw new Error(`${new URL(url).host} respondeu ${response.status}`)
  // Sobrecarregado, o Overpass devolve uma página de erro com status 200; o JSON falha e tentamos outro.
  return (await response.json()) as T
}

interface Found { osm_type: string; osm_id: number; lat: string; lon: string; name: string; boundingbox: string[] }
interface FoundPlace extends Found { address?: Record<string, string> }
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function getCityMap(cityName: string, state: string): Promise<CityMap> {
  const db = getDb()
  const key = `${slugify(cityName)}-${state.toLowerCase()}`
  const [cached] = await db.select().from(cityMaps).where(eq(cityMaps.key, key))
  if (cached && Date.now() - cached.fetchedAt.getTime() < MAX_AGE) return cached.data
  try {
    const data = await lookUp(cityName, state)
    // Resposta de reserva não entra no cache: na próxima tentativa o mapa completo pode vir.
    if (data.source === 'OpenStreetMap' && !data.partial) {
      await db
        .insert(cityMaps)
        .values({ key, data })
        .onConflictDoUpdate({ target: cityMaps.key, set: { data, fetchedAt: new Date() } })
    }
    return data
  } catch (error) {
    if (cached) return cached.data
    if (error instanceof DomainError) throw error
    console.error('falha ao consultar mapa', error)
    throw new DomainError('MAPA', 'O mapa não respondeu agora. Tente de novo em instantes ou adicione o bairro à mão.')
  }
}

async function lookUp(cityName: string, state: string): Promise<CityMap> {
  const search = new URLSearchParams({ format: 'jsonv2', city: cityName, state, country: 'Brasil', limit: '3' })
  const results = await getJson<Found[]>(`https://nominatim.openstreetmap.org/search?${search}`, 8000)
  const town = results.find((r) => r.osm_type === 'relation')
  if (!town) throw new DomainError('MAPA', 'Não achei essa cidade. Confira o nome e a UF.')
  const base = { city: town.name, state, latitude: Number(town.lat), longitude: Number(town.lon) }

  const [south, north, west, east] = town.boundingbox
  const query = `[out:json][timeout:20][bbox:${[south, west, north, east].map(Number).join()}];area(${3_600_000_000 + town.osm_id})->.a;(nwr[place~"^(suburb|neighbourhood|quarter|village|hamlet)$"][name](area.a);relation[boundary=administrative][admin_level~"^(10|11)$"][name](area.a););out tags center;`
  try {
    const { elements } = await Promise.any(
      OVERPASS.map(async (url) => {
        const address = `${url}?data=${encodeURIComponent(query)}`
        // Os servidores públicos recusam em horário cheio; a segunda tentativa costuma passar.
        return getJson<{ elements: OsmElement[] }>(address, 15_000).catch(async () => {
          await pause(1500)
          return getJson<{ elements: OsmElement[] }>(address, 10_000)
        })
      }
      )
    )
    const places = placesFromOsm(elements, town.name)
    if (places.length > 0) return { ...base, source: 'OpenStreetMap', places }
  } catch (error) {
    console.error('Overpass indisponível, usando Nominatim', error)
  }

  // Segunda opção: menos completa (40 por tipo), mas ainda traz a posição. O serviço aceita uma consulta por segundo.
  const nearby: OsmElement[] = []
  for (const place of ['suburb', 'neighbourhood', 'hamlet']) {
    await pause(1100)
    const params = new URLSearchParams({
      format: 'jsonv2', q: `[place=${place}]`, bounded: '1', limit: '40', addressdetails: '1',
      viewbox: [west, north, east, south].join(),
    })
    const results = await getJson<FoundPlace[]>(`https://nominatim.openstreetmap.org/search?${params}`, 8000).catch(() => [])
    for (const { name, lat, lon, address = {} } of results) {
      // A área de busca é um retângulo e pode pegar cidades vizinhas.
      const cityOf = address.city ?? address.town ?? address.municipality ?? address.village
      if (cityOf && slugify(cityOf) === slugify(town.name)) {
        nearby.push({ type: 'node', lat: Number(lat), lon: Number(lon), tags: { name, place } })
      }
    }
  }
  const approximate = placesFromOsm(nearby, town.name)
  if (approximate.length > 0) return { ...base, source: 'OpenStreetMap', partial: true, places: approximate }

  const cities = await getJson<{ id: number; nome: string }[]>(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${state}/municipios`,
    8000
  )
  const code = cities.find((c) => slugify(c.nome) === slugify(town.name))?.id
  const districts = await getJson<{ id: string; nome: string }[]>(
    'https://servicodados.ibge.gov.br/api/v3/agregados/9923/localidades/N102',
    12_000
  )
  return {
    ...base,
    source: 'IBGE',
    places: districts
      .filter((d) => code && d.id.startsWith(String(code)))
      .map((d) => ({ name: d.nome, kind: 'bairro', latitude: null, longitude: null })),
  }
}
