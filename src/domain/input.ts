import { z } from 'zod'

const BRAZILIAN_AREA_CODES = new Set([
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '21',
  '22',
  '24',
  '27',
  '28',
  '31',
  '32',
  '33',
  '34',
  '35',
  '37',
  '38',
  '41',
  '42',
  '43',
  '44',
  '45',
  '46',
  '47',
  '48',
  '49',
  '51',
  '53',
  '54',
  '55',
  '61',
  '62',
  '63',
  '64',
  '65',
  '66',
  '67',
  '68',
  '69',
  '71',
  '73',
  '74',
  '75',
  '77',
  '79',
  '81',
  '82',
  '83',
  '84',
  '85',
  '86',
  '87',
  '88',
  '89',
  '91',
  '92',
  '93',
  '94',
  '95',
  '96',
  '97',
  '98',
  '99',
])

export const BRAZILIAN_STATE_CODES = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const

export const brazilianStateSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(BRAZILIAN_STATE_CODES, { error: 'UF inválida' }))
  .transform((value): string => value)

/**
 * Normalização e formatação de entradas usadas pelas interfaces do Vaivém.
 * Estes helpers não fazem IO e podem ser usados igualmente no vitrine e no painel.
 */

/** Mantém apenas algarismos e limita o tamanho quando solicitado. */
export function digitsOnly(value: string, maxLength?: number): string {
  const digits = value.replace(/\D/g, '')
  return maxLength === undefined ? digits : digits.slice(0, maxLength)
}

/** Formata telefone fixo ou celular brasileiro durante a digitação. */
export function formatBrazilianPhoneInput(value: string): string {
  const digits = normalizeBrazilianPhone(value)
  if (digits.length === 0) return ''
  if (digits.length <= 2) return `(${digits}`

  const areaCode = digits.slice(0, 2)
  const number = digits.slice(2)
  if (number.length <= 4) return `(${areaCode}) ${number}`

  const prefixLength = digits.length === 11 ? 5 : 4
  return `(${areaCode}) ${number.slice(0, prefixLength)}-${number.slice(prefixLength)}`
}

/** Retorna o telefone em formato canônico, somente com DDD e número. */
export function normalizeBrazilianPhone(value: string): string {
  const digits = digitsOnly(value)
  const national =
    (digits.length === 12 || digits.length === 13) && digits.startsWith('55')
      ? digits.slice(2)
      : digits
  return national.slice(0, 11)
}

/** Valida DDD + telefone fixo (10 dígitos) ou celular (11 dígitos, iniciado por 9). */
export function isValidBrazilianPhone(value: string): boolean {
  if (!/^[\d()+\-\s]+$/.test(value)) return false
  const raw = digitsOnly(value)
  if (raw.length > 11 && !((raw.length === 12 || raw.length === 13) && raw.startsWith('55'))) {
    return false
  }
  const digits = normalizeBrazilianPhone(value)
  if (/^(\d)\1+$/.test(digits)) return false
  if (!BRAZILIAN_AREA_CODES.has(digits.slice(0, 2))) return false
  return /^\d{2}[2-5]\d{7}$/.test(digits) || /^\d{2}9\d{8}$/.test(digits)
}

/** Formata CEP brasileiro durante a digitação. */
export function formatCepInput(value: string): string {
  const digits = digitsOnly(value, 8)
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits
}

/** Retorna o CEP somente com os oito algarismos. */
export function normalizeCep(value: string): string {
  return digitsOnly(value, 8)
}

export function isValidCep(value: string): boolean {
  if (!/^\d{5}-?\d{3}$/.test(value)) return false
  const digits = normalizeCep(value)
  return /^\d{8}$/.test(digits) && !/^(\d)\1{7}$/.test(digits)
}

/**
 * Aplica uma máscara monetária contínua, sem símbolo. Cada algarismo digitado
 * desloca os centavos: "1" => "0,01", "12" => "0,12", "123" => "1,23".
 * Vazio continua vazio para permitir limpar campos opcionais controlados.
 */
export function formatBRLInput(value: string): string {
  if (value.includes('-')) return ''
  const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (digits === '') return ''
  const padded = digits.padStart(3, '0')
  const integer = padded.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${integer},${padded.slice(-2)}`
}

/** Mantém a máscara monetária contínua durante a edição. */
export function sanitizeBRLInput(value: string): string {
  return formatBRLInput(value)
}

/**
 * Aplica uma edição do navegador e devolve a máscara com a seleção ajustada.
 * A posição é preservada pela quantidade de dígitos à direita do cursor, mesmo
 * quando a formatação insere ou remove separadores.
 */
export interface BRLInputUpdate {
  value: string
  selectionStart: number
  selectionEnd: number
}

function positionBeforeRightmostDigits(value: string, digitsToRight: number): number {
  if (digitsToRight <= 0) return value.length
  let remaining = digitsToRight
  for (let index = value.length - 1; index >= 0; index -= 1) {
    if (!/\d/.test(value[index] ?? '')) continue
    remaining -= 1
    if (remaining === 0) {
      let position = index
      while (position > 0 && !/\d/.test(value[position - 1] ?? '')) position -= 1
      return position
    }
  }
  return 0
}

function brlInputUpdate(
  value: string,
  digitsToRightOfStart: number,
  digitsToRightOfEnd = digitsToRightOfStart
): BRLInputUpdate {
  const formatted = formatBRLInput(value)
  return {
    value: formatted,
    selectionStart: positionBeforeRightmostDigits(formatted, digitsToRightOfStart),
    selectionEnd: positionBeforeRightmostDigits(formatted, digitsToRightOfEnd),
  }
}

export function updateBRLInput(
  currentValue: string,
  nextValue: string,
  inputType?: string,
  selectionStart = nextValue.length,
  selectionEnd = selectionStart
): BRLInputUpdate {
  if (nextValue.includes('-')) return brlInputUpdate(currentValue, 0)
  if (nextValue === '') return brlInputUpdate('', 0)

  const safeSelectionStart = Math.max(0, Math.min(selectionStart, nextValue.length))
  const safeSelectionEnd = Math.max(safeSelectionStart, Math.min(selectionEnd, nextValue.length))
  let digitsToRightOfStart = nextValue.slice(safeSelectionStart).replace(/\D/g, '').length
  let digitsToRightOfEnd = nextValue.slice(safeSelectionEnd).replace(/\D/g, '').length

  if (inputType?.startsWith('delete')) {
    const currentDigits = currentValue.replace(/\D/g, '')
    const nextDigits = nextValue.replace(/\D/g, '')
    if (/^0+$/.test(currentDigits) && nextDigits.length < currentDigits.length) {
      return brlInputUpdate('', 0)
    }
    if (nextDigits.length >= currentDigits.length) {
      const digitsBeforeCursor = nextDigits.length - digitsToRightOfStart
      const deleteIndex =
        inputType === 'deleteContentBackward' ? digitsBeforeCursor - 1 : digitsBeforeCursor
      if (deleteIndex >= 0 && deleteIndex < currentDigits.length) {
        const editedDigits = `${currentDigits.slice(0, deleteIndex)}${currentDigits.slice(deleteIndex + 1)}`
        const digitsBeforeSelection = deleteIndex
        digitsToRightOfStart = Math.max(editedDigits.length - digitsBeforeSelection, 0)
        digitsToRightOfEnd = digitsToRightOfStart
        return brlInputUpdate(editedDigits, digitsToRightOfStart, digitsToRightOfEnd)
      }
    }
  }
  return brlInputUpdate(nextValue, digitsToRightOfStart, digitsToRightOfEnd)
}

/**
 * Aplica uma máscara de quantidade contínua (3 casas decimais), no mesmo
 * espírito da máscara monetária: cada algarismo digitado desloca as casas
 * decimais — "1" => "0,001", "12" => "0,012", "1200" => "1,200". Usada nos
 * campos de peso/volume do PDV, pra digitar sem precisar da vírgula.
 */
export function formatQuantityMaskInput(value: string): string {
  if (value.includes('-')) return ''
  const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  if (digits === '') return ''
  const padded = digits.padStart(4, '0')
  const integer = padded.slice(0, -3).replace(/^0+(?=\d)/, '') || '0'
  return `${integer},${padded.slice(-3)}`
}

function quantityMaskUpdate(
  value: string,
  digitsToRightOfStart: number,
  digitsToRightOfEnd = digitsToRightOfStart
): BRLInputUpdate {
  const formatted = formatQuantityMaskInput(value)
  return {
    value: formatted,
    selectionStart: positionBeforeRightmostDigits(formatted, digitsToRightOfStart),
    selectionEnd: positionBeforeRightmostDigits(formatted, digitsToRightOfEnd),
  }
}

/** Mantém a máscara de quantidade contínua durante a edição, cursor incluído. */
export function updateQuantityMaskInput(
  currentValue: string,
  nextValue: string,
  inputType?: string,
  selectionStart = nextValue.length,
  selectionEnd = selectionStart
): BRLInputUpdate {
  if (nextValue.includes('-')) return quantityMaskUpdate(currentValue, 0)
  if (nextValue === '') return quantityMaskUpdate('', 0)

  const safeSelectionStart = Math.max(0, Math.min(selectionStart, nextValue.length))
  const safeSelectionEnd = Math.max(safeSelectionStart, Math.min(selectionEnd, nextValue.length))
  let digitsToRightOfStart = nextValue.slice(safeSelectionStart).replace(/\D/g, '').length
  let digitsToRightOfEnd = nextValue.slice(safeSelectionEnd).replace(/\D/g, '').length

  if (inputType?.startsWith('delete')) {
    const currentDigits = currentValue.replace(/\D/g, '')
    const nextDigits = nextValue.replace(/\D/g, '')
    if (/^0+$/.test(currentDigits) && nextDigits.length < currentDigits.length) {
      return quantityMaskUpdate('', 0)
    }
    if (nextDigits.length >= currentDigits.length) {
      const digitsBeforeCursor = nextDigits.length - digitsToRightOfStart
      const deleteIndex =
        inputType === 'deleteContentBackward' ? digitsBeforeCursor - 1 : digitsBeforeCursor
      if (deleteIndex >= 0 && deleteIndex < currentDigits.length) {
        const editedDigits = `${currentDigits.slice(0, deleteIndex)}${currentDigits.slice(deleteIndex + 1)}`
        const digitsBeforeSelection = deleteIndex
        digitsToRightOfStart = Math.max(editedDigits.length - digitsBeforeSelection, 0)
        digitsToRightOfEnd = digitsToRightOfStart
        return quantityMaskUpdate(editedDigits, digitsToRightOfStart, digitsToRightOfEnd)
      }
    }
  }
  return quantityMaskUpdate(nextValue, digitsToRightOfStart, digitsToRightOfEnd)
}

/** Valida o "troco para" já convertido em centavos. */
export function isSufficientChangeAmount(
  changeForCents: number | null,
  totalCents: number
): boolean {
  return (
    changeForCents !== null &&
    Number.isSafeInteger(changeForCents) &&
    Number.isSafeInteger(totalCents) &&
    totalCents >= 0 &&
    changeForCents >= totalCents
  )
}

/** Formata quantidade positiva com até três casas decimais. */
export function formatQuantityInput(value: string): string {
  const sanitized = value.replace(/[^\d,.]/g, '')
  if (sanitized === '') return ''

  const commaIndex = sanitized.lastIndexOf(',')
  const dotIndex = sanitized.lastIndexOf('.')
  let decimalIndex = Math.max(commaIndex, dotIndex)
  if (commaIndex < 0 && dotIndex >= 0) {
    const dots = sanitized.match(/\./g)?.length ?? 0
    const digitsAfterDot = sanitized.length - dotIndex - 1
    if (dots > 1 || digitsAfterDot === 3) decimalIndex = -1
  }

  const integerDigits = digitsOnly(decimalIndex >= 0 ? sanitized.slice(0, decimalIndex) : sanitized)
  const decimalDigits = decimalIndex >= 0 ? digitsOnly(sanitized.slice(decimalIndex + 1), 3) : ''
  const integer = integerDigits.replace(/^0+(?=\d)/, '') || '0'
  return decimalIndex >= 0 ? `${integer},${decimalDigits}` : integer
}

/** Conta letras Unicode, ignorando espaços, números e pontuação. */
export function countLetters(value: string): number {
  return value.match(/\p{L}/gu)?.length ?? 0
}

export function hasMinimumLetters(value: string, minimum = 3): boolean {
  return countLetters(value.trim()) >= minimum
}

export const emailSchema = z.string().trim().email('e-mail inválido').max(200)

export function isValidEmail(value: string): boolean {
  return emailSchema.safeParse(value).success
}
