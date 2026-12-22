import { DomainError } from './errors'

export interface OptionChoice { id: string; name: string; priceCents: number }
/** Grupo de adicionais já só com as opções disponíveis. */
export interface OptionGroup { id: string; name: string; min: number; max: number; options: OptionChoice[] }
/** Como a escolha fica gravada no pedido, mesmo que o adicional mude depois. */
export interface ChosenOption extends OptionChoice { group: string }

/** Se faltarem opções no dia, o mínimo cai junto para o produto não ficar impossível de pedir. */
export const requiredCount = (group: OptionGroup) => Math.min(group.min, group.options.length)

/** Confere as escolhas contra os grupos do produto. Loja e servidor usam a mesma regra. */
export function resolveOptions(groups: OptionGroup[], ids: readonly string[]): { chosen: ChosenOption[]; extraCents: number } {
  const wanted = new Set(ids)
  const chosen = groups.flatMap((group) => {
    const picked = group.options.filter((option) => wanted.has(option.id))
    const min = requiredCount(group)
    if (picked.length < min) throw new DomainError('ADICIONAIS', min === 1 ? `Escolha: ${group.name}.` : `Escolha ${min} em ${group.name}.`)
    if (picked.length > group.max) throw new DomainError('ADICIONAIS', `Escolha no máximo ${group.max} em ${group.name}.`)
    return picked.map((option) => ({ id: option.id, name: option.name, priceCents: option.priceCents, group: group.name }))
  })
  if (chosen.length !== wanted.size) throw new DomainError('ADICIONAIS', 'Um adicional escolhido não está mais disponível.')
  return { chosen, extraCents: chosen.reduce((sum, option) => sum + option.priceCents, 0) }
}

/** Preço de uma unidade com os adicionais que ainda existem. */
export const unitPrice = (product: { priceCents: number; groups: OptionGroup[] }, ids: readonly string[]) =>
  product.groups.flatMap((g) => g.options).reduce((sum, o) => (ids.includes(o.id) ? sum + o.priceCents : sum), product.priceCents)

export const optionsText = (options: { name: string }[]) => options.map((o) => o.name).join(', ')
