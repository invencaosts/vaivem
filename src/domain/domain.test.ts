import { forwardPath } from './order'
import { describe, expect, it } from 'vitest'
import { can, homeFor } from './access'
import { resolveDeliveryFee } from './delivery'
import { bestRoute, promisedMinutes } from './route'
import { resolveOptions, type OptionGroup } from './options'
import { bestPromotionalPrice, type PromotionRule } from './promotions'
import { hexToHsv, hsvToHex } from '../lib/hsv'
import { placesFromOsm } from './places'
import { checkSend, storeLimits } from './send-limits'
import { canTransitionOrder, nextOrderStatuses } from './order'
import { computeEffectivePrice } from './pricing'
import { computeStoreOpenState, splitOvernightInterval } from './store-hours'
import { isValidBrazilianPhone, isValidCep } from './input'

const address = {
  zipCode: '57000000', street: 'Rua do Farol', number: '120', district: 'FAROL ',
  city: 'Maceió', state: 'AL', complement: null, reference: null,
}
const region = { id: 'r1', name: 'Farol', city: 'Maceio', state: 'AL', feeCents: 600, wholeCity: false }
const base = { address, fixedFeeCents: 900, freeFromCents: 10000, merchandiseCents: 5000 }

describe('entrega', () => {
  it('casa bairro ignorando acento, caixa e espaço', () => {
    expect(resolveDeliveryFee({ ...base, regions: [region] }).feeCents).toBe(600)
  })
  it('usa taxa fixa sem regiões e zera a partir do limite', () => {
    expect(resolveDeliveryFee({ ...base, regions: [] }).feeCents).toBe(900)
    expect(resolveDeliveryFee({ ...base, regions: [region], merchandiseCents: 10000 }).feeCents).toBe(0)
  })
  it('recusa bairro fora da área mesmo com entrega grátis', () => {
    expect(() =>
      resolveDeliveryFee({ ...base, regions: [{ ...region, name: 'Centro' }], merchandiseCents: 99999 })
    ).toThrow('Ainda não entregamos')
  })
})

describe('etapas do pedido', () => {
  it('retirada não sai para entrega; entrega não pula a rua', () => {
    expect(nextOrderStatuses('READY', 'PICKUP')).toEqual(['DELIVERED', 'CANCELLED'])
    expect(nextOrderStatuses('READY', 'DELIVERY')).toEqual(['OUT_FOR_DELIVERY', 'CANCELLED'])
  })
  it('estado final não volta', () => {
    expect(canTransitionOrder('DELIVERED', 'CANCELLED', 'DELIVERY')).toBe(false)
  })
})

describe('preço e horário', () => {
  it('ignora promoção que não reduz o preço', () => {
    expect(computeEffectivePrice(1000, 1000).onPromotion).toBe(false)
    expect(computeEffectivePrice(1000, 800).effectivePriceCents).toBe(800)
  })
  it('respeita fuso da loja e expediente que vira a noite', () => {
    // Sexta 22:00 às 02:00 em Maceió (UTC-3).
    const hours = splitOvernightInterval({ weekday: 5, opensAt: '22:00', closesAt: '02:00' })
    const open = (iso: string) => computeStoreOpenState(hours, 'America/Maceio', new Date(iso)).open
    expect(open('2026-12-26T04:30:00Z')).toBe(true) // sábado 01:30
    expect(open('2026-12-26T05:30:00Z')).toBe(false) // sábado 02:30
  })
  it('valida telefone e CEP', () => {
    expect(isValidBrazilianPhone('(82) 99999-1234')).toBe(true)
    expect(isValidBrazilianPhone('(20) 99999-1234')).toBe(false)
    expect(isValidCep('57000-000')).toBe(true)
  })
})

it('kanban só avança e respeita retirada', () => {
  expect(forwardPath('PENDING', 'READY', 'DELIVERY')).toEqual(['CONFIRMED', 'PREPARING', 'READY'])
  expect(forwardPath('READY', 'DELIVERED', 'PICKUP')).toEqual(['DELIVERED'])
  expect(forwardPath('READY', 'OUT_FOR_DELIVERY', 'PICKUP')).toBeNull()
  expect(forwardPath('READY', 'PREPARING', 'DELIVERY')).toBeNull()
  expect(forwardPath('CANCELLED', 'DELIVERED', 'DELIVERY')).toBeNull()
})

describe('cidade toda', () => {
  const at = (district: string) => ({
    address: { zipCode: '49400000', street: 'Rua A', number: '1', district, city: 'Lagarto', state: 'SE', complement: null, reference: null },
    fixedFeeCents: 900, freeFromCents: null, merchandiseCents: 1000,
    regions: [
      { id: '1', name: 'Toda a cidade', city: 'Lagarto', state: 'SE', feeCents: 1500, wholeCity: true },
      { id: '2', name: 'Silvio Romero', city: 'Lagarto', state: 'SE', feeCents: 500, wholeCity: false },
    ],
  })
  it('usa a taxa do bairro e, sem ele, a da cidade', () => {
    expect(resolveDeliveryFee(at('Sílvio  Romero')).feeCents).toBe(500)
    expect(resolveDeliveryFee(at('Povoado Brejo')).feeCents).toBe(1500)
    const other = at('Centro')
    expect(() => resolveDeliveryFee({ ...other, address: { ...other.address, city: 'Aracaju' } })).toThrow()
  })
})

describe('mapa da cidade', () => {
  it('junta repetidos, prefere bairro e ignora o que não é área', () => {
    const places = placesFromOsm([
      { type: 'node', lat: 1, lon: 2, tags: { place: 'hamlet', name: 'Brejo' } },
      { type: 'node', lat: 1, lon: 2, tags: { place: 'suburb', name: 'Centro' } },
      { type: 'relation', center: { lat: 3, lon: 4 }, tags: { boundary: 'administrative', name: 'centro' } },
      { type: 'node', lat: 1, lon: 2, tags: { place: 'farm', name: 'Fazenda' } },
      { type: 'node', lat: 1, lon: 2, tags: { place: 'suburb', name: 'Lagarto' } },
    ], 'Lagarto')
    expect(places.map((p) => [p.name, p.kind])).toEqual([['Brejo', 'povoado'], ['Centro', 'bairro']])
  })
})

describe('limites de envio', () => {
  const none = { secondsSinceLastToPhone: null, phoneHour: 0, phoneDay: 0, ipHour: 0, storeMinute: 0, storeHour: 0, storeDay: 0 }
  const now = new Date('2026-12-22T12:00:00Z')
  const fresh = storeLimits(now, now)
  it('segura repetição por número, aparelho e loja', () => {
    expect(checkSend(none, fresh)).toBeNull()
    expect(checkSend({ ...none, secondsSinceLastToPhone: 20 }, fresh)).toContain('40 segundos')
    expect(checkSend({ ...none, phoneHour: 3 }, fresh)).not.toBeNull()
    expect(checkSend({ ...none, ipHour: 8 }, fresh)).not.toBeNull()
    expect(checkSend({ ...none, storeMinute: 3 }, fresh)).not.toBeNull()
    expect(checkSend({ ...none, storeHour: 20 }, fresh)).not.toBeNull()
  })
  it('número novo envia menos que número antigo', () => {
    expect(fresh.day).toBeLessThan(storeLimits(new Date('2026-12-01T12:00:00Z'), now).day)
    expect(storeLimits(null, now)).toEqual(fresh)
  })
})

describe('acessos', () => {
  it('master vê tudo; os outros só o que foi marcado', () => {
    expect(can({ role: 'MASTER', permissions: [] }, 'site')).toBe(true)
    expect(can({ role: 'COURIER', permissions: ['deliveries'] }, 'orders')).toBe(false)
    expect(homeFor({ role: 'COURIER', permissions: ['deliveries'] })).toBe('/painel/entregas')
  })
})

describe('promoções', () => {
  const product = { id: 'p', categoryId: 'c', priceCents: 1999 }
  const rule = (extra: Partial<PromotionRule>): PromotionRule => ({ scope: 'STORE', kind: 'PERCENT', value: 10, productIds: [], categoryIds: [], ...extra })
  it('aplica o melhor preço entre loja, categoria e produto', () => {
    expect(bestPromotionalPrice([rule({})], product)).toBe(1799)
    expect(bestPromotionalPrice([rule({}), rule({ scope: 'CATEGORIES', categoryIds: ['c'], kind: 'AMOUNT', value: 500 })], product)).toBe(1499)
    expect(bestPromotionalPrice([rule({ scope: 'PRODUCTS', productIds: ['outro'] })], product)).toBeNull()
  })
  it('nunca zera nem aumenta', () => {
    expect(bestPromotionalPrice([rule({ kind: 'AMOUNT', value: 1999 })], product)).toBeNull()
    expect(bestPromotionalPrice([rule({ kind: 'PRICE', value: 3000 })], product)).toBeNull()
  })
})

describe('seletor de cor', () => {
  it('vai e volta sem mudar a cor', () => {
    for (const hex of ['#d7263d', '#f2b705', '#0f7a45', '#1d4ed8', '#5f3dc4', '#000000', '#ffffff', '#1f1f1f']) expect(hsvToHex(hexToHsv(hex))).toBe(hex)
  })
})

describe('adicionais', () => {
  const groups: OptionGroup[] = [
    { id: 'g', name: 'Ponto', min: 1, max: 1, options: [{ id: 'a', name: 'Ao ponto', priceCents: 0 }] },
    { id: 'h', name: 'Extras', min: 0, max: 2, options: ['x', 'y', 'z'].map((id) => ({ id, name: id, priceCents: 300 })) },
  ]
  it('soma os escolhidos e respeita mínimo e máximo', () => {
    expect(resolveOptions(groups, ['a', 'x', 'y']).extraCents).toBe(600)
    expect(() => resolveOptions(groups, ['x'])).toThrow('Ponto')
    expect(() => resolveOptions(groups, ['a', 'x', 'y', 'z'])).toThrow('no máximo 2')
    expect(() => resolveOptions(groups, ['a', 'sumiu'])).toThrow('disponível')
  })
  it('mínimo cai quando faltam opções no dia', () => {
    expect(resolveOptions([{ ...groups[1], min: 2, options: groups[1].options.slice(0, 1) }], ['x']).extraCents).toBe(300)
  })
})

describe('rota do entregador', () => {
  // Pontos em linha: saída em 0, paradas em 1, 2 e 3 (100 s cada passo).
  const seconds = [0, 1, 2, 3].map((a) => [0, 1, 2, 3].map((b) => Math.abs(a - b) * 100))
  it('sem prazo apertado, segue o caminho mais curto', () => {
    expect(bestRoute({ seconds, hasOrigin: true, deadlines: [9999, null, 9999] })).toEqual({ order: [0, 1, 2], arrivals: [100, 380, 660] })
  })
  it('desvia para cumprir o prazo', () => {
    expect(bestRoute({ seconds, hasOrigin: true, deadlines: [null, null, 320] }).order[0]).toBe(2)
  })
  it('com muitas paradas, visita cada uma uma vez e não piora a ordem natural', () => {
    const many = Array.from({ length: 13 }, (_, a) => Array.from({ length: 13 }, (_, b) => Math.abs(a - b) * 60))
    expect(bestRoute({ seconds: many, hasOrigin: true, deadlines: Array(12).fill(null) }).order).toEqual([...Array(12).keys()])
    expect(bestRoute({ seconds: many.slice(1).map((r) => r.slice(1)), hasOrigin: false, deadlines: Array(12).fill(null) }).order).toHaveLength(12)
  })
  it('lê o prazo escrito pela loja', () => {
    expect(['30 a 40 min', '1h30', '1 hora', '45-60 minutos', 'rapidinho', null].map(promisedMinutes)).toEqual([40, 90, 60, 60, null, null])
  })
})
