import { expect, it } from 'vitest'
import { buildPalette, contrast, themeCss } from './color'

const BRANDS = ['#e11d2e', '#0f7a45', '#ffd400', '#1947e5', '#ff7a00', '#d946a6', '#000000', '#ffffff', '#808080', '#b6f23c']

it.each(BRANDS)('%s gera uma paleta legível', (brand) => {
  const p = buildPalette(brand)
  expect(contrast(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5)
  expect(contrast(p.strong, p.scale[50])).toBeGreaterThanOrEqual(4.5)
  expect(contrast(p.onDark, p.scale[950])).toBeGreaterThanOrEqual(4.5)
  expect(contrast(p.scale[200], p.scale[950])).toBeGreaterThanOrEqual(7)
  expect(contrast('#ffffff', p.scale[900])).toBeGreaterThanOrEqual(7)
  expect(contrast(p.ink, '#ffffff')).toBeGreaterThanOrEqual(12)
  expect(contrast(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5)
})

it('o tom escuro do vermelho é avermelhado, não verde', () => {
  const [r, g, b] = buildPalette('#e11d2e').scale[950].match(/\w\w/g)!.map((v) => Number.parseInt(v, 16))
  expect(r).toBeGreaterThan(g * 2)
  expect(r).toBeGreaterThan(b * 2)
})

it('não escreve CSS a partir de cor inválida', () => {
  expect(themeCss('red;}body{display:none')).toBe('')
})
