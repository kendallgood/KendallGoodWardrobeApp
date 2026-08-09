/** Color extraction, naming, and pairing logic. */

export interface HSL {
  h: number // 0-360
  s: number // 0-1
  l: number // 0-1
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

export function rgbToHsl(r: number, g: number, b: number): HSL {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === rn) h = ((gn - bn) / d) % 6
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  h = h * 60
  if (h < 0) h += 360
  return { h, s, l }
}

export function hexToHsl(hex: string): HSL {
  const [r, g, b] = hexToRgb(hex)
  return rgbToHsl(r, g, b)
}

/** True when a color reads as a neutral — it goes with essentially anything. */
export function isNeutral(hex: string): boolean {
  const { s, l } = hexToHsl(hex)
  if (s < 0.16) return true // grays, black, white
  if (l < 0.16) return true // near-black anything
  const { h } = hexToHsl(hex)
  // Beiges, tans, camels and denim-navy behave as neutrals in a wardrobe.
  if (h >= 20 && h <= 50 && s < 0.4) return true
  if (h >= 200 && h <= 245 && l < 0.3) return true
  return false
}

const NAMED_COLORS: { name: string; hex: string }[] = [
  { name: 'Black', hex: '#111111' },
  { name: 'Charcoal', hex: '#3b3f45' },
  { name: 'Gray', hex: '#8b8f95' },
  { name: 'Light gray', hex: '#c9ccd1' },
  { name: 'White', hex: '#f7f7f5' },
  { name: 'Cream', hex: '#f2e8d5' },
  { name: 'Beige', hex: '#ddccb0' },
  { name: 'Tan', hex: '#c9a678' },
  { name: 'Camel', hex: '#b0813f' },
  { name: 'Brown', hex: '#6b4b32' },
  { name: 'Rust', hex: '#a4471f' },
  { name: 'Orange', hex: '#e2761b' },
  { name: 'Mustard', hex: '#d1a415' },
  { name: 'Yellow', hex: '#f0d33a' },
  { name: 'Olive', hex: '#71762f' },
  { name: 'Green', hex: '#3f8f4a' },
  { name: 'Sage', hex: '#96a888' },
  { name: 'Emerald', hex: '#0f7a5a' },
  { name: 'Teal', hex: '#22808c' },
  { name: 'Light blue', hex: '#8ec2e0' },
  { name: 'Blue', hex: '#2f6fc4' },
  { name: 'Navy', hex: '#1d2a52' },
  { name: 'Denim', hex: '#4b6a92' },
  { name: 'Purple', hex: '#6b3fa0' },
  { name: 'Lavender', hex: '#b9a5d8' },
  { name: 'Plum', hex: '#5e2a44' },
  { name: 'Magenta', hex: '#b5308a' },
  { name: 'Pink', hex: '#e58aae' },
  { name: 'Blush', hex: '#eec4c0' },
  { name: 'Coral', hex: '#e97362' },
  { name: 'Red', hex: '#c22f2f' },
  { name: 'Burgundy', hex: '#6d1f2d' },
  { name: 'Gold', hex: '#c9a227' },
  { name: 'Silver', hex: '#b9bec4' },
]

/** Weighted RGB distance — cheap, and accurate enough for naming a swatch. */
function rgbDistance(a: [number, number, number], b: [number, number, number]): number {
  const rMean = (a[0] + b[0]) / 2
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db,
  )
}

export function colorName(hex: string): string {
  const rgb = hexToRgb(hex)
  let best = NAMED_COLORS[0]
  let bestD = Infinity
  for (const c of NAMED_COLORS) {
    const d = rgbDistance(rgb, hexToRgb(c.hex))
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best.name
}

/** The palette offered when you want to correct an auto-detected color. */
export const COLOR_PALETTE = NAMED_COLORS

/**
 * Pull the dominant colors out of an image's opaque pixels.
 *
 * Pixels are bucketed in a coarse HSL grid so that near-identical shades merge,
 * then buckets are ranked by pixel count. Transparent pixels (cut out by the
 * background remover) and the extreme edges of the frame are ignored.
 */
export function extractColors(imageData: ImageData, max = 3): string[] {
  const { data, width, height } = imageData
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>()

  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4
      const a = data[i + 3]
      if (a < 200) continue
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const { h, s, l } = rgbToHsl(r, g, b)
      // Ignore blown-out highlights and deep shadow; they are lighting, not color.
      if (l > 0.97 || l < 0.03) continue
      const hb = s < 0.12 ? 'n' : Math.round(h / 18) // 20 hue buckets, or "neutral"
      const sb = Math.round(s * 4)
      const lb = Math.round(l * 6)
      const key = `${hb}:${sb}:${lb}`
      const cur = buckets.get(key)
      if (cur) {
        cur.count++
        cur.r += r
        cur.g += g
        cur.b += b
      } else {
        buckets.set(key, { count: 1, r, g, b })
      }
    }
  }

  const ranked = [...buckets.values()].sort((a, b) => b.count - a.count)
  if (!ranked.length) return ['#8b8f95']

  const total = ranked.reduce((n, b) => n + b.count, 0)
  const out: string[] = []
  for (const b of ranked) {
    // Skip slivers — a 3% sliver is usually a button or a shadow, not a color.
    if (out.length && b.count / total < 0.06) break
    const hex = rgbToHex(b.r / b.count, b.g / b.count, b.b / b.count)
    // Merge anything visually indistinguishable from a color we already took.
    if (out.some((o) => rgbDistance(hexToRgb(o), hexToRgb(hex)) < 60)) continue
    out.push(hex)
    if (out.length >= max) break
  }
  return out.length ? out : ['#8b8f95']
}

/**
 * Score how well two colors sit together, 0 (clash) to 1 (great).
 * Neutrals pair with everything; otherwise analogous and complementary hues
 * score well and the awkward middle distance scores poorly.
 */
export function pairScore(a: string, b: string): number {
  const aN = isNeutral(a)
  const bN = isNeutral(b)
  if (aN && bN) return 0.9
  if (aN || bN) return 0.95

  const ha = hexToHsl(a)
  const hb = hexToHsl(b)
  let diff = Math.abs(ha.h - hb.h)
  if (diff > 180) diff = 360 - diff

  let score: number
  if (diff <= 20) score = 0.85 // same family — tonal, reads intentional
  else if (diff <= 45) score = 0.8 // analogous
  else if (diff >= 150) score = 0.8 // complementary
  else if (diff >= 105) score = 0.6 // split complement, workable
  else score = 0.32 // the awkward zone

  // Two loud saturated colors together are riskier than one loud + one soft.
  if (ha.s > 0.6 && hb.s > 0.6 && diff > 20 && diff < 150) score -= 0.1
  // Very different lightness adds contrast, which usually helps.
  if (Math.abs(ha.l - hb.l) > 0.28) score += 0.06

  return Math.max(0, Math.min(1, score))
}

/** Average pairwise harmony across a whole outfit's colors. */
export function paletteScore(colorsPerItem: string[][]): number {
  const primaries = colorsPerItem.map((c) => c[0]).filter(Boolean)
  if (primaries.length < 2) return 0.8
  let total = 0
  let n = 0
  for (let i = 0; i < primaries.length; i++) {
    for (let j = i + 1; j < primaries.length; j++) {
      total += pairScore(primaries[i], primaries[j])
      n++
    }
  }
  return n ? total / n : 0.8
}

/** Readable text color for a swatch background. */
export function contrastText(hex: string): string {
  const [r, g, b] = hexToRgb(hex)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.6 ? '#2c2622' : '#ffffff'
}
