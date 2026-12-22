import type { OrderLocation } from '../db/schema'
import type { Address } from '../domain/checkout'
import { roughMetres, roughSeconds, type Point } from '../domain/route'

// Saem daqui só o endereço ou as coordenadas. Nome, telefone e itens do cliente nunca vão junto.
const HEADERS = { 'User-Agent': 'delivery-store-admin/1.0', 'Accept-Language': 'pt-BR' }
const NOMINATIM = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org'
const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org'

async function getJson<T>(url: string, timeout: number): Promise<T> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeout), cache: 'no-store' })
  if (!response.ok) throw new Error(`${new URL(url).host} respondeu ${response.status}`)
  return (await response.json()) as T
}

// O serviço público aceita uma consulta por segundo, somando todos os entregadores.
let queue: Promise<unknown> = Promise.resolve()
function search(params: Record<string, string>) {
  interface Place { lat: string; lon: string; address?: { house_number?: string } }
  const query = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'br', addressdetails: '1', ...params })
  const result = queue.then(() => getJson<Place[]>(`${NOMINATIM}/search?${query}`, 7000))
  queue = result.catch(() => undefined).then(() => new Promise((resolve) => setTimeout(resolve, 1100)))
  return result
}

/** Posição do endereço. Sem o número no mapa, vale a rua; sem a rua, o bairro. */
async function locate(address: Address): Promise<OrderLocation | null> {
  const place = { city: address.city, state: address.state }
  const [street] = await search({ street: `${address.number} ${address.street}`, ...place })
  if (street) return { latitude: Number(street.lat), longitude: Number(street.lon), exact: Boolean(street.address?.house_number) }
  const [district] = await search({ q: `${address.district}, ${address.city}, ${address.state}` })
  return district ? { latitude: Number(district.lat), longitude: Number(district.lon), exact: false } : null
}

const coordinates = (points: Point[]) => points.map((p) => `${p.longitude.toFixed(5)},${p.latitude.toFixed(5)}`).join(';')

/** Tempo e distância pelas ruas entre todos os pontos. Se o serviço falhar, estima pela linha reta. */
async function matrix(points: Point[]) {
  try {
    const data = await getJson<{ durations: (number | null)[][]; distances: (number | null)[][] }>(
      `${OSRM}/table/v1/driving/${coordinates(points)}?annotations=duration,distance`, 7000
    )
    const fill = (table: (number | null)[][], rough: typeof roughMetres) => points.map((a, i) => points.map((b, j) => table[i]?.[j] ?? rough(a, b)))
    return { seconds: fill(data.durations, roughSeconds), metres: fill(data.distances, roughMetres), estimated: false }
  } catch (error) {
    console.error('serviço de rotas indisponível, usando linha reta', error)
    const all = (rough: typeof roughMetres) => points.map((a) => points.map((b) => rough(a, b)))
    return { seconds: all(roughSeconds), metres: all(roughMetres), estimated: true }
  }
}

/** Desenho do caminho pelas ruas, só para o mapa. */
async function line(points: Point[]): Promise<[number, number][]> {
  if (points.length < 2) return []
  try {
    const data = await getJson<{ routes: { geometry: { coordinates: [number, number][] } }[] }>(
      `${OSRM}/route/v1/driving/${coordinates(points)}?overview=simplified&geometries=geojson`, 6000
    )
    return data.routes[0].geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude])
  } catch {
    return []
  }
}

export const mapServices = { locate, matrix, line }
export type MapServices = typeof mapServices
