/**
 * Photo pipeline: decode → downscale → (optional) background removal → crop →
 * encode. Runs entirely on-device with canvas; nothing is uploaded anywhere.
 */

export const FULL_MAX = 1200
export const THUMB_MAX = 400

export interface ProcessResult {
  full: Blob
  thumb: Blob
  /** Dominant colors, sampled from the subject only when the background is cut. */
  imageData: ImageData
  /** True when background removal ran but looked like it failed, so it was skipped. */
  removalSkipped: boolean
}

export async function fileToImage(file: File | Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('That file could not be read as an image.'))
      img.src = url
    })
    // Some browsers need an explicit decode before drawing large photos.
    if (img.decode) await img.decode().catch(() => undefined)
    return img
  } finally {
    // Revoke on the next tick so the decode above still has the URL available.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

export function drawScaled(img: HTMLImageElement, max: number): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, w, h)
  return canvas
}

function colorDist(
  d: Uint8ClampedArray,
  i: number,
  r: number,
  g: number,
  b: number,
): number {
  const dr = d[i] - r
  const dg = d[i + 1] - g
  const db = d[i + 2] - b
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

/**
 * Remove a plain-ish background by flooding inward from the frame edges.
 *
 * A pixel joins the background when it is close to the neighbour it was reached
 * from (which tolerates gradients and shadows) *and* still in the same
 * ballpark as the average border color (which stops the fill leaking through a
 * soft edge and eating the garment).
 *
 * @param tolerance 0-100 from the UI slider; higher removes more.
 * @returns the number of pixels made transparent.
 */
export function removeBackground(canvas: HTMLCanvasElement, tolerance: number): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const { width: w, height: h } = canvas
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data

  const localTol = 8 + (tolerance / 100) * 52
  const globalTol = localTol * 2.1

  // Average border color, used as the global reference.
  let br = 0
  let bg = 0
  let bb = 0
  let bn = 0
  const sample = (x: number, y: number) => {
    const i = (y * w + x) * 4
    br += d[i]
    bg += d[i + 1]
    bb += d[i + 2]
    bn++
  }
  for (let x = 0; x < w; x++) {
    sample(x, 0)
    sample(x, h - 1)
  }
  for (let y = 0; y < h; y++) {
    sample(0, y)
    sample(w - 1, y)
  }
  br /= bn
  bg /= bn
  bb /= bn

  const visited = new Uint8Array(w * h)
  const stack = new Int32Array(w * h)
  let sp = 0

  const pushIfBg = (p: number, fromI: number) => {
    if (visited[p]) return
    const i = p * 4
    if (colorDist(d, i, d[fromI], d[fromI + 1], d[fromI + 2]) > localTol) return
    if (colorDist(d, i, br, bg, bb) > globalTol) return
    visited[p] = 1
    stack[sp++] = p
  }

  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) {
      const p = y * w + x
      if (!visited[p] && colorDist(d, p * 4, br, bg, bb) <= globalTol) {
        visited[p] = 1
        stack[sp++] = p
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (const x of [0, w - 1]) {
      const p = y * w + x
      if (!visited[p] && colorDist(d, p * 4, br, bg, bb) <= globalTol) {
        visited[p] = 1
        stack[sp++] = p
      }
    }
  }

  let removed = 0
  while (sp > 0) {
    const p = stack[--sp]
    removed++
    const i = p * 4
    const x = p % w
    const y = (p / w) | 0
    if (x > 0) pushIfBg(p - 1, i)
    if (x < w - 1) pushIfBg(p + 1, i)
    if (y > 0) pushIfBg(p - w, i)
    if (y < h - 1) pushIfBg(p + w, i)
  }

  // Feather: a pixel's alpha is the share of its 3x3 neighbourhood kept.
  const alpha = new Uint8ClampedArray(w * h)
  for (let p = 0; p < w * h; p++) alpha[p] = visited[p] ? 0 : 255
  const soft = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        soft[p] = alpha[p]
        continue
      }
      let sum = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) sum += alpha[p + dy * w + dx]
      soft[p] = sum / 9
    }
  }
  for (let p = 0; p < w * h; p++) d[p * 4 + 3] = soft[p]

  ctx.putImageData(img, 0, 0)
  return removed
}

/** Trim fully transparent margins so the garment fills its card. */
export function cropToContent(canvas: HTMLCanvasElement, padding = 8): HTMLCanvasElement {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const { width: w, height: h } = canvas
  const d = ctx.getImageData(0, 0, w, h).data
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 24) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return canvas // fully transparent — nothing to crop to
  minX = Math.max(0, minX - padding)
  minY = Math.max(0, minY - padding)
  maxX = Math.min(w - 1, maxX + padding)
  maxY = Math.min(h - 1, maxY + padding)
  const cw = maxX - minX + 1
  const ch = maxY - minY + 1
  if (cw === w && ch === h) return canvas
  const out = document.createElement('canvas')
  out.width = cw
  out.height = ch
  out.getContext('2d')!.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch)
  return out
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))),
      type,
      quality,
    )
  })
}

export function resizeCanvas(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  if (scale === 1) return src
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(src.width * scale))
  out.height = Math.max(1, Math.round(src.height * scale))
  const ctx = out.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, out.width, out.height)
  return out
}

export function getImageData(canvas: HTMLCanvasElement): ImageData {
  return canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height)
}

/**
 * Full pipeline for one uploaded photo.
 * Transparency requires PNG, so cut-out images are PNG and originals are JPEG.
 */
export async function processPhoto(
  file: File | Blob,
  opts: { removeBg: boolean; tolerance: number },
): Promise<ProcessResult> {
  return processImage(await fileToImage(file), opts)
}

/**
 * Same pipeline, but starting from an already-decoded image — the tuner
 * re-runs this on every slider change and should not re-decode the file.
 */
export async function processImage(
  img: HTMLImageElement,
  opts: { removeBg: boolean; tolerance: number },
): Promise<ProcessResult> {
  let canvas = drawScaled(img, FULL_MAX)
  let removalSkipped = false

  if (opts.removeBg) {
    const total = canvas.width * canvas.height
    const removed = removeBackground(canvas, opts.tolerance)
    const ratio = removed / total
    // Almost everything gone means the fill leaked into the garment; almost
    // nothing gone means the background was too busy. Either way, keep the photo.
    if (ratio > 0.94 || ratio < 0.02) {
      removalSkipped = true
      canvas = drawScaled(img, FULL_MAX)
    } else {
      canvas = cropToContent(canvas)
    }
  }

  const transparent = opts.removeBg && !removalSkipped
  const imageData = getImageData(canvas)
  const full = await canvasToBlob(
    canvas,
    transparent ? 'image/png' : 'image/jpeg',
    transparent ? undefined : 0.86,
  )
  const thumbCanvas = resizeCanvas(canvas, THUMB_MAX)
  const thumb = await canvasToBlob(
    thumbCanvas,
    transparent ? 'image/png' : 'image/jpeg',
    transparent ? undefined : 0.8,
  )
  return { full, thumb, imageData, removalSkipped }
}

/** Inspiration photos keep their background — they're whole looks, not cut-outs. */
export async function processInspirationPhoto(file: File | Blob) {
  const img = await fileToImage(file)
  const canvas = drawScaled(img, 1400)
  const full = await canvasToBlob(canvas, 'image/jpeg', 0.85)
  const thumb = await canvasToBlob(resizeCanvas(canvas, 500), 'image/jpeg', 0.8)
  return { full, thumb }
}
