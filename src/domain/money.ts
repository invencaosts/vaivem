/**
 * Aritmética monetária e de quantidade do Vaivém.
 *
 * REGRA DO PROJETO: dinheiro nunca é `float`.
 * Todo valor monetário trafega e é persistido como INTEIRO em CENTAVOS (BRL).
 * Toda quantidade trafega e é persistida como INTEIRO em MILÉSIMOS de unidade
 * (permite venda por peso — 1,235 kg = 1235 — sem introduzir ponto flutuante).
 *
 */

/** Valor monetário inteiro em centavos. Ex.: R$ 10,00 => 1000 */
export type Cents = number

/** Quantidade inteira em milésimos de unidade. Ex.: 2 un => 2000; 1,235 kg => 1235 */
export type Milli = number

export const QUANTITY_SCALE = 1000

export class MoneyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MoneyError'
  }
}

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} deve ser inteiro seguro, recebido: ${String(value)}`)
  }
}

/** Garante que o valor é um inteiro de centavos válido (aceita negativos: estornos/sangrias). */
export function asCents(value: number): Cents {
  assertSafeInteger(value, 'valor em centavos')
  return value
}

/** Garante inteiro de milésimos válido. */
export function asMilli(value: number): Milli {
  assertSafeInteger(value, 'quantidade em milésimos')
  return value
}

/**
 * Arredondamento half-up simétrico (0,5 sempre se afasta do zero).
 * `Math.round` em JS enviesa negativos (-0.5 => -0). Aqui -0,5 => -1.
 */
export function roundHalfUp(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value)
}

/** Converte um valor decimal em reais para centavos. Use apenas na borda de entrada (parsing). */
export function realToCents(value: number): Cents {
  if (!Number.isFinite(value)) throw new MoneyError(`valor inválido: ${String(value)}`)
  return roundHalfUp(value * 100)
}

/** Converte centavos para reais (apenas para exibição/exportação, nunca para cálculo). */
export function centsToReal(cents: Cents): number {
  return asCents(cents) / 100
}

/** Converte quantidade decimal (ex.: 1.235) para milésimos. Use apenas na borda de entrada. */
export function quantityToMilli(value: number): Milli {
  if (!Number.isFinite(value)) throw new MoneyError(`quantidade inválida: ${String(value)}`)
  return roundHalfUp(value * QUANTITY_SCALE)
}

/** Converte milésimos para quantidade decimal (exibição). */
export function milliToQuantity(milli: Milli): number {
  return asMilli(milli) / QUANTITY_SCALE
}

/**
 * Multiplica preço unitário (centavos) por quantidade (milésimos).
 * Resultado em centavos, arredondado half-up. Esta é a ÚNICA forma
 * autorizada de calcular total de linha no sistema inteiro.
 */
export function multiplyByQuantity(unitPriceCents: Cents, quantityMilli: Milli): Cents {
  asCents(unitPriceCents)
  asMilli(quantityMilli)
  return roundHalfUp((unitPriceCents * quantityMilli) / QUANTITY_SCALE)
}

/** Soma segura de centavos. */
export function sumCents(values: readonly Cents[]): Cents {
  return values.reduce<Cents>((acc, v) => acc + asCents(v), 0)
}

/**
 * Aplica desconto percentual sobre um valor em centavos.
 * `percent` é expresso em centésimos de por cento (basis points / 100):
 * 10% => 1000. Evita float no armazenamento do percentual.
 */
export const PERCENT_SCALE = 10_000

export function percentOf(baseCents: Cents, percentScaled: number): Cents {
  asCents(baseCents)
  assertSafeInteger(percentScaled, 'percentual escalado')
  return roundHalfUp((baseCents * percentScaled) / PERCENT_SCALE)
}

/**
 * Rateia um valor em centavos entre N parcelas proporcionalmente aos pesos,
 * garantindo que a soma das partes seja EXATAMENTE igual ao total.
 * Usado para distribuir desconto de cabeçalho entre itens da venda.
 */
export function allocateCents(totalCents: Cents, weights: readonly number[]): Cents[] {
  asCents(totalCents)
  const totalWeight = weights.reduce((a, b) => a + b, 0)
  if (weights.length === 0) return []
  if (totalWeight <= 0) {
    // Sem peso: distribui igualmente, sobra vai para os primeiros.
    const base = Math.trunc(totalCents / weights.length)
    const out = weights.map(() => base)
    let remainder = totalCents - base * weights.length
    for (let i = 0; remainder !== 0; i = (i + 1) % out.length) {
      const step = remainder > 0 ? 1 : -1
      out[i] = (out[i] ?? 0) + step
      remainder -= step
    }
    return out
  }

  const out: Cents[] = []
  let allocated = 0
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i] ?? 0
    const share = roundHalfUp((totalCents * w) / totalWeight)
    out.push(share)
    allocated += share
  }
  // Corrige a diferença de arredondamento no item de maior peso.
  const diff = totalCents - allocated
  if (diff !== 0) {
    let maxIdx = 0
    for (let i = 1; i < weights.length; i++) {
      if ((weights[i] ?? 0) > (weights[maxIdx] ?? 0)) maxIdx = i
    }
    out[maxIdx] = (out[maxIdx] ?? 0) + diff
  }
  return out
}

/** Formata centavos como moeda pt-BR. Ex.: 123456 => "R$ 1.234,56" */
export function formatBRL(cents: Cents): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(centsToReal(cents))
}

/** Formata centavos sem símbolo. Ex.: 123456 => "1.234,56" */
export function formatAmount(cents: Cents): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(centsToReal(cents))
}

/**
 * Formata quantidade em milésimos de forma enxuta:
 * inteiros sem casas decimais, fracionários com até 3 casas.
 */
export function formatQuantity(milli: Milli): string {
  const value = milliToQuantity(milli)
  const isInteger = milli % QUANTITY_SCALE === 0
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: isInteger ? 0 : 3,
    maximumFractionDigits: 3,
  }).format(value)
}

/**
 * Interpreta entrada digitada pelo operador ("10,50", "10.50", "1050")
 * como valor monetário em centavos. Retorna null se não for parseável.
 */
export function parseBRLInput(input: string): Cents | null {
  const trimmed = input.trim().replace(/^R\$\s*/i, '')
  if (trimmed === '') return null
  if (!/^-?[\d.,]+$/.test(trimmed)) return null

  const negative = trimmed.startsWith('-')
  const unsigned = negative ? trimmed.slice(1) : trimmed
  const commaIndex = unsigned.lastIndexOf(',')
  const dotIndex = unsigned.lastIndexOf('.')
  let decimalIndex = Math.max(commaIndex, dotIndex)
  if (commaIndex < 0 && dotIndex >= 0) {
    const dots = unsigned.match(/\./g)?.length ?? 0
    const digitsAfterDot = unsigned.length - dotIndex - 1
    if (dots > 1 || digitsAfterDot === 3) decimalIndex = -1
  }

  const integerDigits = (decimalIndex >= 0 ? unsigned.slice(0, decimalIndex) : unsigned).replace(
    /\D/g,
    ''
  )
  const decimalDigits = decimalIndex >= 0 ? unsigned.slice(decimalIndex + 1).replace(/\D/g, '') : ''
  if (integerDigits === '' || decimalDigits.length > 2) return null
  const normalized = `${negative ? '-' : ''}${integerDigits}${decimalIndex >= 0 ? `.${decimalDigits}` : ''}`
  const value = Number(normalized)
  if (!Number.isFinite(value)) return null
  const cents = realToCents(value)
  return Number.isSafeInteger(cents) ? cents : null
}

/** Interpreta entrada de quantidade ("2", "1,235") em milésimos. Null se inválida. */
export function parseQuantityInput(input: string): Milli | null {
  const trimmed = input.trim()
  if (trimmed === '') return null
  const normalized = trimmed.replace(/\./g, '#').replace(/,/g, '.').replace(/#/g, '')
  if (!/^\d*\.?\d*$/.test(normalized) || normalized === '.') return null
  const value = Number(normalized)
  if (!Number.isFinite(value) || value < 0) return null
  return quantityToMilli(value)
}
