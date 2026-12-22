/** Paleta da loja: uma cor escolhida vira tons claros e escuros da mesma família. */
type Lch = [l: number, c: number, h: number]

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

function linearRgb(hex: string): number[] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => toLinear(c / 255))
}

function toLch(hex: string): Lch {
  const [r, g, b] = linearRgb(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]
}

function fromLch([L, startC, h]: Lch): string {
  // Reduz a saturação até a cor caber na tela, sem mudar o tom.
  for (let c = startC; ; c -= 0.004) {
    const chroma = Math.max(0, c)
    const a = chroma * Math.cos(h)
    const b = chroma * Math.sin(h)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
    if (chroma === 0 || rgb.every((v) => v >= -0.0005 && v <= 1.0005)) {
      const byte = (v: number) => Math.round(255 * toGamma(Math.min(1, Math.max(0, v))))
      return `#${rgb.map((v) => byte(v).toString(16).padStart(2, '0')).join('')}`
    }
  }
}

const luminance = (hex: string) => {
  const [r, g, b] = linearRgb(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/** Texto claro ou escuro, o que tiver maior contraste sobre a cor. */
export function readableOn(hex: string): '#ffffff' | '#111111' {
  return contrast(hex, '#ffffff') >= contrast(hex, '#111111') ? '#ffffff' : '#111111'
}

const STEPS = {
  50: [0.975, 0.1], 100: [0.945, 0.22], 200: [0.89, 0.45], 300: [0.81, 0.72], 400: [0.73, 0.95],
  500: [0.645, 1], 600: [0.565, 1], 700: [0.48, 0.95], 800: [0.38, 0.7], 900: [0.285, 0.44], 950: [0.21, 0.28],
} as const
type Step = keyof typeof STEPS

export function buildPalette(brand: string) {
  const [, chroma, hue] = toLch(brand)
  const tone = (l: number, c: number) => fromLch([l, c, hue])
  const scale = Object.fromEntries(
    Object.entries(STEPS).map(([step, [l, factor]]) => [step, tone(l, chroma * factor)])
  ) as Record<Step, string>
  const pick = (options: string[], against: string, minimum: number) =>
    options.find((c) => contrast(c, against) >= minimum) ?? options[options.length - 1]
  // Cor quase branca sumiria num botão sobre fundo branco.
  const primary = contrast(brand, '#ffffff') < 1.25 ? scale[900] : brand.toLowerCase()
  const tint = Math.min(chroma, 0.12)
  return {
    scale,
    primary,
    onPrimary: readableOn(primary),
    /** Marca em texto ou ícone sobre fundo claro. */
    strong: pick([primary, scale[600], scale[700], scale[800], scale[900]], scale[50], 4.5),
    /** Marca em texto, ícone ou gráfico sobre o tom escuro. */
    onDark: pick([primary, scale[500], scale[400], scale[300], scale[200]], scale[950], 5),
    ink: tone(0.2, tint * 0.25),
    muted: tone(0.48, tint * 0.18),
    surface: tone(0.972, tint * 0.06),
    border: tone(0.915, tint * 0.1),
  }
}

/** Variáveis CSS da loja. A cor precisa ser um hexadecimal já validado. */
export function themeVars(brand: string): Record<string, string> {
  const p = buildPalette(brand)
  return {
    ...Object.fromEntries(Object.entries(p.scale).map(([step, hex]) => [`--brand-${step}`, hex])),
    '--primary': p.primary,
    '--primary-foreground': p.onPrimary,
    '--brand-strong': p.strong,
    '--brand-on-dark': p.onDark,
    '--ring': p.strong,
    '--ink': p.ink,
    '--foreground': p.ink,
    '--card-foreground': p.ink,
    '--popover-foreground': p.ink,
    '--muted-foreground': p.muted,
    '--surface': p.surface,
    '--muted': p.surface,
    '--border': p.border,
    '--input': p.border,
  }
}

export function themeCss(brand: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(brand)) return ''
  return `:root{${Object.entries(themeVars(brand)).map(([k, v]) => `${k}:${v}`).join(';')}}`
}
