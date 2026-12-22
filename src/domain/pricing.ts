/**
 * Preço normal, promocional e efetivo do storefront.
 *
 * Regra: o preço promocional só é aplicado dentro da vigência
 * (`startsAt <= now <= endsAt`) e nunca pode ser maior ou igual ao preço
 * normal — isso é validado na entrada (`productPromotionInputSchema` em
 * http.ts) e reforçado aqui na leitura.
 */
import type { Cents } from './money'

export interface EffectivePrice {
  salePriceCents: Cents
  /** Preço promocional vigente agora, ou null se não há promoção ativa. */
  promotionalPriceCents: Cents | null
  /** Preço que o cliente efetivamente paga: promocional se vigente, senão normal. */
  effectivePriceCents: Cents
  discountCents: Cents
  onPromotion: boolean
}

export function computeEffectivePrice(
  salePriceCents: Cents,
  activePromotionalPriceCents: Cents | null
): EffectivePrice {
  const onPromotion =
    activePromotionalPriceCents !== null && activePromotionalPriceCents < salePriceCents
  const effectivePriceCents = onPromotion ? (activePromotionalPriceCents as Cents) : salePriceCents
  return {
    salePriceCents,
    promotionalPriceCents: onPromotion ? activePromotionalPriceCents : null,
    effectivePriceCents,
    discountCents: salePriceCents - effectivePriceCents,
    onPromotion,
  }
}

export interface PromotionPeriod {
  active: boolean
  startsAt: string
  endsAt: string
}

/** A promoção está em vigor no instante `nowIso`? */
export function isPromotionActive(promotion: PromotionPeriod, nowIso: string): boolean {
  return promotion.active && promotion.startsAt <= nowIso && nowIso <= promotion.endsAt
}

export interface DatePeriod {
  startsAt: string
  endsAt: string
}

/**
 * Dois períodos (já filtrados por `active = true` na consulta) se sobrepõem?
 * Usado para impedir duas promoções vigentes simultaneamente sobre um produto.
 */
export function promotionPeriodsOverlap(a: DatePeriod, b: DatePeriod): boolean {
  return a.startsAt <= b.endsAt && b.startsAt <= a.endsAt
}
