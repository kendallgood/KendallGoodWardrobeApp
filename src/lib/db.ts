import type { Inspiration, Item, Outfit, Settings, WearLog } from '../types'
import { DEFAULT_SETTINGS } from './defaults'

const DB_NAME = 'wardrobe'
const DB_VERSION = 1

export const STORES = {
  items: 'items',
  outfits: 'outfits',
  inspiration: 'inspiration',
  wearLog: 'wearLog',
  images: 'images',
  meta: 'meta',
} as const

type StoreName = (typeof STORES)[keyof typeof STORES]

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORES.items))
        db.createObjectStore(STORES.items, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.outfits))
        db.createObjectStore(STORES.outfits, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.inspiration))
        db.createObjectStore(STORES.inspiration, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.wearLog))
        db.createObjectStore(STORES.wearLog, { keyPath: 'date' })
      // Images are stored as Blobs keyed by a generated id, kept out of the
      // record stores so listing the closet never deserializes photo data.
      if (!db.objectStoreNames.contains(STORES.images)) db.createObjectStore(STORES.images)
      if (!db.objectStoreNames.contains(STORES.meta)) db.createObjectStore(STORES.meta)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('Database is open in another tab. Close it and reload.'))
  })
  return dbPromise
}

function tx<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        const req = run(t.objectStore(store))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

export function getAll<T>(store: StoreName): Promise<T[]> {
  return tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>)
}

export function get<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return tx<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
}

export function put<T>(store: StoreName, value: T, key?: IDBValidKey): Promise<IDBValidKey> {
  return tx<IDBValidKey>(store, 'readwrite', (s) => s.put(value as unknown as never, key))
}

export function del(store: StoreName, key: IDBValidKey): Promise<undefined> {
  return tx<undefined>(store, 'readwrite', (s) => s.delete(key) as IDBRequest<undefined>)
}

export function clear(store: StoreName): Promise<undefined> {
  return tx<undefined>(store, 'readwrite', (s) => s.clear() as IDBRequest<undefined>)
}

/** Write many records in one transaction — used by bulk upload and restore. */
export async function putMany<T>(
  store: StoreName,
  values: T[],
  keyFor?: (v: T) => IDBValidKey,
): Promise<void> {
  if (!values.length) return
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(store, 'readwrite')
    const s = t.objectStore(store)
    for (const v of values) s.put(v as unknown as never, keyFor ? keyFor(v) : undefined)
    t.oncomplete = () => resolve()
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

/* ---------- image blobs ---------- */

export function putImage(id: string, blob: Blob): Promise<IDBValidKey> {
  return put(STORES.images, blob, id)
}

export function getImage(id: string): Promise<Blob | undefined> {
  return get<Blob>(STORES.images, id)
}

export function deleteImage(id: string): Promise<undefined> {
  return del(STORES.images, id)
}

/* ---------- typed record helpers ---------- */

export const itemsStore = {
  all: () => getAll<Item>(STORES.items),
  put: (v: Item) => put(STORES.items, v),
  del: (id: string) => del(STORES.items, id),
}

export const outfitsStore = {
  all: () => getAll<Outfit>(STORES.outfits),
  put: (v: Outfit) => put(STORES.outfits, v),
  del: (id: string) => del(STORES.outfits, id),
}

export const inspirationStore = {
  all: () => getAll<Inspiration>(STORES.inspiration),
  put: (v: Inspiration) => put(STORES.inspiration, v),
  del: (id: string) => del(STORES.inspiration, id),
}

export const wearLogStore = {
  all: () => getAll<WearLog>(STORES.wearLog),
  put: (v: WearLog) => put(STORES.wearLog, v),
  del: (date: string) => del(STORES.wearLog, date),
}

/* ---------- settings ---------- */

const SETTINGS_KEY = 'settings'

export async function loadSettings(): Promise<Settings> {
  const stored = await get<Partial<Settings>>(STORES.meta, SETTINGS_KEY)
  if (!stored) return { ...DEFAULT_SETTINGS }
  // Merge so a settings object saved by an older version still gets new fields.
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    categories: stored.categories?.length ? stored.categories : DEFAULT_SETTINGS.categories,
    occasions: stored.occasions?.length ? stored.occasions : DEFAULT_SETTINGS.occasions,
  }
}

export function saveSettings(s: Settings): Promise<IDBValidKey> {
  return put(STORES.meta, s, SETTINGS_KEY)
}

/** Rough on-disk usage, when the browser is willing to say. */
export async function estimateUsage(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null
  const e = await navigator.storage.estimate()
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 }
}

/**
 * Ask the browser to keep this data even under storage pressure. Safari and
 * Chrome grant this silently for installed / frequently-used sites.
 */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  try {
    if (await navigator.storage.persisted?.()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export function uid(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14)
  return `${prefix}${Date.now().toString(36)}-${rand}`
}
