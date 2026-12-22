import type { Address } from './checkout'
import { DomainError } from './errors'

export interface DeliveryRegion {
  id: string
  name: string
  city: string
  state: string
  feeCents: number
  wholeCity: boolean
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(bairro|povoado|pov\.?) /, '')

/**
 * Taxa de entrega. Sem regiões cadastradas vale a taxa fixa da loja; com
 * regiões, vale a taxa do bairro ou, se houver, a da cidade toda.
 */
export function resolveDeliveryFee(input: {
  address: Address
  regions: readonly DeliveryRegion[]
  fixedFeeCents: number
  freeFromCents: number | null
  merchandiseCents: number
}): { feeCents: number; region: DeliveryRegion | null } {
  const { address, regions } = input
  let region: DeliveryRegion | null = null
  if (regions.length > 0) {
    const inCity = regions.filter(
      (r) =>
        normalize(r.city) === normalize(address.city) &&
        r.state.toUpperCase() === address.state.toUpperCase()
    )
    region =
      inCity.find((r) => !r.wholeCity && normalize(r.name) === normalize(address.district)) ??
      inCity.find((r) => r.wholeCity) ??
      null
    if (!region) throw new DomainError('FORA_DA_AREA', 'Ainda não entregamos nesse endereço.')
  }
  const free = input.freeFromCents !== null && input.merchandiseCents >= input.freeFromCents
  return { feeCents: free ? 0 : (region?.feeCents ?? input.fixedFeeCents), region }
}
