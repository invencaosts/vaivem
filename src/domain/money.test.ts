import { describe, it } from 'vitest'
import assert from 'node:assert/strict'
import {
  allocateCents,
  formatBRL,
  formatQuantity,
  multiplyByQuantity,
  parseBRLInput,
  parseQuantityInput,
  percentOf,
  quantityToMilli,
  realToCents,
  roundHalfUp,
  sumCents,
  MoneyError,
} from './money'

describe('money', () => {
  it('nunca usa float para somar dinheiro', () => {
    // O caso clássico 0.1 + 0.2 !== 0.3 não pode existir no domínio.
    assert.equal(sumCents([realToCents(0.1), realToCents(0.2)]), 30)
    assert.equal(sumCents([10, 20, 30]), 60)
  })

  it('roundHalfUp é simétrico em torno do zero', () => {
    assert.equal(roundHalfUp(0.5), 1)
    assert.equal(roundHalfUp(-0.5), -1)
    assert.equal(roundHalfUp(2.4), 2)
    assert.equal(roundHalfUp(-2.6), -3)
  })

  it('rejeita valores não inteiros em centavos', () => {
    assert.throws(() => multiplyByQuantity(10.5, 1000), MoneyError)
  })

  it('multiplica preço unitário por quantidade fracionada', () => {
    // 1,235 kg a R$ 12,90/kg = R$ 15,9315 -> R$ 15,93
    assert.equal(multiplyByQuantity(1290, quantityToMilli(1.235)), 1593)
    // 2 un a R$ 10,00 = R$ 20,00
    assert.equal(multiplyByQuantity(1000, quantityToMilli(2)), 2000)
    // 3 un a R$ 3,33 = R$ 9,99
    assert.equal(multiplyByQuantity(333, quantityToMilli(3)), 999)
  })

  it('percentOf usa escala inteira', () => {
    assert.equal(percentOf(10_000, 1000), 1000) // 10% de R$ 100,00
    assert.equal(percentOf(999, 500), 50) // 5% de R$ 9,99 = 0,4995 -> 0,50
  })

  it('allocateCents preserva o total exato', () => {
    const parts = allocateCents(100, [1, 1, 1])
    assert.equal(sumCents(parts), 100)
    assert.deepEqual(parts.length, 3)

    const weighted = allocateCents(1000, [2000, 750])
    assert.equal(sumCents(weighted), 1000)

    const negative = allocateCents(-7, [1, 1, 1])
    assert.equal(sumCents(negative), -7)
  })

  it('allocateCents distribui igualmente quando não há peso', () => {
    const parts = allocateCents(10, [0, 0, 0])
    assert.equal(sumCents(parts), 10)
  })

  it('formata em pt-BR', () => {
    // O Intl separa "R$" do número com NBSP (U+00A0) ou narrow NBSP (U+202F).
    const normalize = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ')
    assert.equal(normalize(formatBRL(123456)), 'R$ 1.234,56')
    assert.equal(normalize(formatBRL(0)), 'R$ 0,00')
  })

  it('formata quantidade sem casas quando inteira', () => {
    assert.equal(formatQuantity(2000), '2')
    assert.equal(formatQuantity(1235), '1,235')
  })

  it('faz parse de entrada digitada pelo operador', () => {
    assert.equal(parseBRLInput('10,50'), 1050)
    assert.equal(parseBRLInput('10.50'), 1050)
    assert.equal(parseBRLInput('R$ 1.234,56'), 123456)
    assert.equal(parseBRLInput('7'), 700)
    assert.equal(parseBRLInput(''), null)
    assert.equal(parseBRLInput('abc'), null)
  })

  it('faz parse de quantidade digitada', () => {
    assert.equal(parseQuantityInput('2'), 2000)
    assert.equal(parseQuantityInput('1,235'), 1235)
    assert.equal(parseQuantityInput('-1'), null)
    assert.equal(parseQuantityInput('x'), null)
  })
})
