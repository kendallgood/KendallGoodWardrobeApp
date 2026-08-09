import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type {
  Category,
  Inspiration,
  Item,
  Occasion,
  Outfit,
  Settings,
  WearLog,
} from './types'
import {
  deleteImage,
  inspirationStore,
  itemsStore,
  loadSettings,
  outfitsStore,
  requestPersistence,
  saveSettings,
  uid,
  wearLogStore,
} from './lib/db'
import { DEFAULT_SETTINGS } from './lib/defaults'

interface StoreValue {
  ready: boolean
  items: Item[]
  outfits: Outfit[]
  inspiration: Inspiration[]
  wearLog: WearLog[]
  settings: Settings
  categories: Category[]
  occasions: Occasion[]

  itemById: (id: string) => Item | undefined
  categoryById: (id: string) => Category | undefined
  occasionById: (id: string) => Occasion | undefined

  saveItem: (item: Item) => Promise<void>
  deleteItem: (id: string) => Promise<void>
  saveOutfit: (outfit: Outfit) => Promise<void>
  deleteOutfit: (id: string) => Promise<void>
  saveInspiration: (inspo: Inspiration) => Promise<void>
  deleteInspiration: (id: string) => Promise<void>
  setWearLog: (log: WearLog) => Promise<void>
  clearWearLog: (date: string) => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  reloadAll: () => Promise<void>
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [outfits, setOutfits] = useState<Outfit[]>([])
  const [inspiration, setInspiration] = useState<Inspiration[]>([])
  const [wearLog, setWearLog] = useState<WearLog[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)

  const reloadAll = useCallback(async () => {
    const [i, o, ins, w, s] = await Promise.all([
      itemsStore.all(),
      outfitsStore.all(),
      inspirationStore.all(),
      wearLogStore.all(),
      loadSettings(),
    ])
    setItems(i.sort((a, b) => b.createdAt - a.createdAt))
    setOutfits(o.sort((a, b) => b.createdAt - a.createdAt))
    setInspiration(ins.sort((a, b) => b.createdAt - a.createdAt))
    setWearLog(w)
    setSettings(s)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await reloadAll()
      // Installed / bookmarked sites usually get this without a prompt, and it
      // keeps the browser from evicting photos when storage runs low.
      void requestPersistence()
      if (!cancelled) setReady(true)
    })().catch((err) => {
      console.error('Could not open the wardrobe database', err)
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [reloadAll])

  const saveItem = useCallback(async (item: Item) => {
    await itemsStore.put(item)
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === item.id)
      if (idx === -1) return [item, ...prev]
      const next = [...prev]
      next[idx] = item
      return next
    })
  }, [])

  const deleteItem = useCallback(async (id: string) => {
    const target = await itemsStore.all().then((all) => all.find((i) => i.id === id))
    await itemsStore.del(id)
    if (target) {
      await deleteImage(target.imageId).catch(() => undefined)
      await deleteImage(target.thumbId).catch(() => undefined)
    }
    setItems((prev) => prev.filter((i) => i.id !== id))
    // An outfit that lost a piece should stop showing a phantom slot.
    const affected = (await outfitsStore.all()).filter((o) => o.itemIds.includes(id))
    for (const o of affected) {
      const next = { ...o, itemIds: o.itemIds.filter((x) => x !== id) }
      await outfitsStore.put(next)
    }
    if (affected.length)
      setOutfits((prev) =>
        prev.map((o) =>
          o.itemIds.includes(id) ? { ...o, itemIds: o.itemIds.filter((x) => x !== id) } : o,
        ),
      )
  }, [])

  const saveOutfit = useCallback(async (outfit: Outfit) => {
    await outfitsStore.put(outfit)
    setOutfits((prev) => {
      const idx = prev.findIndex((o) => o.id === outfit.id)
      if (idx === -1) return [outfit, ...prev]
      const next = [...prev]
      next[idx] = outfit
      return next
    })
  }, [])

  const deleteOutfit = useCallback(async (id: string) => {
    await outfitsStore.del(id)
    setOutfits((prev) => prev.filter((o) => o.id !== id))
  }, [])

  const saveInspiration = useCallback(async (inspo: Inspiration) => {
    await inspirationStore.put(inspo)
    setInspiration((prev) => {
      const idx = prev.findIndex((i) => i.id === inspo.id)
      if (idx === -1) return [inspo, ...prev]
      const next = [...prev]
      next[idx] = inspo
      return next
    })
  }, [])

  const deleteInspiration = useCallback(async (id: string) => {
    const target = (await inspirationStore.all()).find((i) => i.id === id)
    await inspirationStore.del(id)
    if (target) {
      await deleteImage(target.imageId).catch(() => undefined)
      await deleteImage(target.thumbId).catch(() => undefined)
    }
    setInspiration((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const setWearLogEntry = useCallback(async (log: WearLog) => {
    await wearLogStore.put(log)
    setWearLog((prev) => {
      const idx = prev.findIndex((w) => w.date === log.date)
      if (idx === -1) return [...prev, log]
      const next = [...prev]
      next[idx] = log
      return next
    })
  }, [])

  const clearWearLog = useCallback(async (date: string) => {
    await wearLogStore.del(date)
    setWearLog((prev) => prev.filter((w) => w.date !== date))
  }, [])

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      void saveSettings(next)
      return next
    })
  }, [])

  const value = useMemo<StoreValue>(() => {
    const itemIndex = new Map(items.map((i) => [i.id, i]))
    const catIndex = new Map(settings.categories.map((c) => [c.id, c]))
    const occIndex = new Map(settings.occasions.map((o) => [o.id, o]))
    return {
      ready,
      items,
      outfits,
      inspiration,
      wearLog,
      settings,
      categories: [...settings.categories].sort((a, b) => a.order - b.order),
      occasions: [...settings.occasions].sort((a, b) => a.order - b.order),
      itemById: (id) => itemIndex.get(id),
      categoryById: (id) => catIndex.get(id),
      occasionById: (id) => occIndex.get(id),
      saveItem,
      deleteItem,
      saveOutfit,
      deleteOutfit,
      saveInspiration,
      deleteInspiration,
      setWearLog: setWearLogEntry,
      clearWearLog,
      updateSettings,
      reloadAll,
    }
  }, [
    ready,
    items,
    outfits,
    inspiration,
    wearLog,
    settings,
    saveItem,
    deleteItem,
    saveOutfit,
    deleteOutfit,
    saveInspiration,
    deleteInspiration,
    setWearLogEntry,
    clearWearLog,
    updateSettings,
    reloadAll,
  ])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}

export { uid }
