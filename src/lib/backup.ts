import type { Inspiration, Item, Outfit, Settings, WearLog } from '../types'
import {
  STORES,
  clear,
  getAll,
  getImage,
  putImage,
  putMany,
  saveSettings,
} from './db'
import { createZip, readZip } from './zip'

const FORMAT = 'wardrobe-backup'
const FORMAT_VERSION = 1

interface BackupManifest {
  format: typeof FORMAT
  version: number
  exportedAt: number
  counts: { items: number; outfits: number; inspiration: number; wearLog: number }
  settings: Settings
  items: Item[]
  outfits: Outfit[]
  inspiration: Inspiration[]
  wearLog: WearLog[]
  /** imageId -> path inside the zip. */
  images: Record<string, string>
}

function extFor(blob: Blob): string {
  if (blob.type.includes('png')) return 'png'
  if (blob.type.includes('webp')) return 'webp'
  return 'jpg'
}

export interface ExportProgress {
  done: number
  total: number
}

/** Bundle the whole wardrobe — records and photos — into a single .zip. */
export async function exportBackup(
  settings: Settings,
  onProgress?: (p: ExportProgress) => void,
): Promise<{ blob: Blob; filename: string }> {
  const [items, outfits, inspiration, wearLog] = await Promise.all([
    getAll<Item>(STORES.items),
    getAll<Outfit>(STORES.outfits),
    getAll<Inspiration>(STORES.inspiration),
    getAll<WearLog>(STORES.wearLog),
  ])

  const imageIds = new Set<string>()
  for (const it of items) {
    imageIds.add(it.imageId)
    imageIds.add(it.thumbId)
  }
  for (const ins of inspiration) {
    imageIds.add(ins.imageId)
    imageIds.add(ins.thumbId)
  }

  const images: Record<string, string> = {}
  const entries: { name: string; data: Blob }[] = []
  const ids = [...imageIds].filter(Boolean)

  let done = 0
  for (const id of ids) {
    const blob = await getImage(id)
    done++
    onProgress?.({ done, total: ids.length })
    if (!blob) continue
    const path = `images/${id}.${extFor(blob)}`
    images[id] = path
    entries.push({ name: path, data: blob })
  }

  const manifest: BackupManifest = {
    format: FORMAT,
    version: FORMAT_VERSION,
    exportedAt: Date.now(),
    counts: {
      items: items.length,
      outfits: outfits.length,
      inspiration: inspiration.length,
      wearLog: wearLog.length,
    },
    settings,
    items,
    outfits,
    inspiration,
    wearLog,
    images,
  }

  entries.unshift({
    name: 'wardrobe.json',
    data: new Blob([JSON.stringify(manifest)], { type: 'application/json' }),
  })
  entries.push({
    name: 'README.txt',
    data: new Blob(
      [
        'Wardrobe backup\n\n' +
          'Open the Wardrobe app, go to Settings > Restore from backup, and pick this file.\n' +
          'Your photos are in the images/ folder if you ever want them directly.\n',
      ],
      { type: 'text/plain' },
    ),
  })

  const blob = await createZip(entries)
  const stamp = new Date().toISOString().slice(0, 10)
  return { blob, filename: `wardrobe-backup-${stamp}.zip` }
}

export interface RestoreSummary {
  items: number
  outfits: number
  inspiration: number
  wearLog: number
  images: number
  missingImages: number
  exportedAt: number
}

/**
 * Restore from a backup file.
 * @param mode 'replace' wipes the current wardrobe first; 'merge' keeps it and
 *   adds anything whose id isn't already present.
 */
export async function restoreBackup(
  file: Blob,
  mode: 'replace' | 'merge',
  onProgress?: (p: ExportProgress) => void,
): Promise<RestoreSummary> {
  const files = await readZip(file)
  const manifestBlob = files.get('wardrobe.json')
  if (!manifestBlob) throw new Error('That zip is not a wardrobe backup (no wardrobe.json inside).')

  const manifest = JSON.parse(await manifestBlob.text()) as BackupManifest
  if (manifest.format !== FORMAT) throw new Error('That file is not a wardrobe backup.')
  if (manifest.version > FORMAT_VERSION)
    throw new Error('That backup was made by a newer version of the app.')

  if (mode === 'replace') {
    await Promise.all([
      clear(STORES.items),
      clear(STORES.outfits),
      clear(STORES.inspiration),
      clear(STORES.wearLog),
      clear(STORES.images),
    ])
  }

  const existing =
    mode === 'merge'
      ? {
          items: new Set((await getAll<Item>(STORES.items)).map((i) => i.id)),
          outfits: new Set((await getAll<Outfit>(STORES.outfits)).map((o) => o.id)),
          inspiration: new Set((await getAll<Inspiration>(STORES.inspiration)).map((i) => i.id)),
          wearLog: new Set((await getAll<WearLog>(STORES.wearLog)).map((w) => w.date)),
        }
      : null

  const newItems = (manifest.items ?? []).filter((i) => !existing?.items.has(i.id))
  const newOutfits = (manifest.outfits ?? []).filter((o) => !existing?.outfits.has(o.id))
  const newInspo = (manifest.inspiration ?? []).filter((i) => !existing?.inspiration.has(i.id))
  const newLogs = (manifest.wearLog ?? []).filter((w) => !existing?.wearLog.has(w.date))

  const imageEntries = Object.entries(manifest.images ?? {})
  let restoredImages = 0
  let missingImages = 0
  let done = 0
  const batch: { id: string; blob: Blob }[] = []

  for (const [id, path] of imageEntries) {
    const blob = files.get(path)
    done++
    onProgress?.({ done, total: imageEntries.length })
    if (!blob) {
      missingImages++
      continue
    }
    // Slices from readZip are views on the source file; materialize the bytes so
    // the stored Blob does not keep the whole backup alive.
    batch.push({ id, blob: new Blob([await blob.arrayBuffer()], { type: guessType(path) }) })
    restoredImages++
    if (batch.length >= 20) {
      await writeImages(batch)
      batch.length = 0
    }
  }
  if (batch.length) await writeImages(batch)

  await Promise.all([
    putMany(STORES.items, newItems),
    putMany(STORES.outfits, newOutfits),
    putMany(STORES.inspiration, newInspo),
    putMany(STORES.wearLog, newLogs),
  ])

  if (manifest.settings) await saveSettings(manifest.settings)

  return {
    items: newItems.length,
    outfits: newOutfits.length,
    inspiration: newInspo.length,
    wearLog: newLogs.length,
    images: restoredImages,
    missingImages,
    exportedAt: manifest.exportedAt,
  }
}

function guessType(path: string): string {
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.webp')) return 'image/webp'
  return 'image/jpeg'
}

async function writeImages(batch: { id: string; blob: Blob }[]) {
  for (const b of batch) await putImage(b.id, b.blob)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
