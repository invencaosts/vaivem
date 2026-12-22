export const PROMOTION_SCOPES = ['STORE', 'CATEGORIES', 'PRODUCTS'] as const
export type PromotionScope = (typeof PROMOTION_SCOPES)[number]
/** PERCENT: % de desconto. AMOUNT: centavos a menos. PRICE: preço final em centavos. */
export const PROMOTION_KINDS = ['PERCENT', 'AMOUNT', 'PRICE'] as const
export type PromotionKind = (typeof PROMOTION_KINDS)[number]

export interface PromotionRule {
  scope: PromotionScope
  kind: PromotionKind
  value: number
  productIds: readonly string[]
  categoryIds: readonly string[]
}
interface Priced {
  id: string
  categoryId: string
  priceCents: number
}

const applies = (rule: PromotionRule, product: Priced) =>
  rule.scope === 'STORE' ||
  (rule.scope === 'CATEGORIES' ? rule.categoryIds.includes(product.categoryId) : rule.productIds.includes(product.id))

export function promotionPrice(rule: Pick<PromotionRule, 'kind' | 'value'>, priceCents: number): number {
  if (rule.kind === 'PERCENT') return Math.round((priceCents * (100 - rule.value)) / 100)
  return rule.kind === 'AMOUNT' ? priceCents - rule.value : rule.value
}

/** Promoções não se somam: vale a que deixa o produto mais barato. Nunca zera nem aumenta o preço. */
export function bestPromotionalPrice(rules: readonly PromotionRule[], product: Priced): number | null {
  const prices = rules
    .filter((rule) => applies(rule, product))
    .map((rule) => promotionPrice(rule, product.priceCents))
    .filter((price) => price > 0 && price < product.priceCents)
  return prices.length > 0 ? Math.min(...prices) : null
}

export type PromotionStatus = 'Ativa' | 'Agendada' | 'Encerrada' | 'Pausada'
export function promotionStatus(p: { active: boolean; startsAt: Date; endsAt: Date | null }, now = new Date()): PromotionStatus {
  if (p.endsAt && p.endsAt <= now) return 'Encerrada'
  if (!p.active) return 'Pausada'
  return p.startsAt > now ? 'Agendada' : 'Ativa'
}
