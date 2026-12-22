import type { Address } from './checkout'

const query = (a: Address) =>
  encodeURIComponent(
    `${a.street}, ${a.number}, ${a.district}, ${a.city} - ${a.state}, ${a.zipCode.replace(/^(\d{5})(\d{3})$/, '$1-$2')}, Brasil`
  )

/** Links universais: no celular abrem o aplicativo; no computador, o site. */
export const googleMapsRoute = (address: Address) =>
  `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${query(address)}`
export const wazeRoute = (address: Address) => `https://waze.com/ul?navigate=yes&q=${query(address)}`

/** O Google aceita até três paradas antes do destino no celular. */
export const TRIP_STOPS = 4
/** Rota com as próximas paradas na ordem recebida, saindo de onde a pessoa está. */
export function googleMapsTrip(addresses: Address[]) {
  const stops = addresses.slice(0, TRIP_STOPS).map(query)
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${stops.pop()}${stops.length ? `&waypoints=${stops.join('%7C')}` : ''}`
}
