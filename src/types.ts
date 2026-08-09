/** Shared data shapes for the whole app. Everything lives in IndexedDB on-device. */

/**
 * The role an item plays in an outfit. Categories are user-editable, but each
 * one maps to a slot so the outfit builder and suggester know how to use it.
 */
export type Slot =
  | 'top'
  | 'bottom'
  | 'dress'
  | 'outerwear'
  | 'shoes'
  | 'bag'
  | 'accessory'
  | 'jewelry'

export interface Category {
  id: string
  name: string
  slot: Slot
  emoji: string
  order: number
}

export type Season = 'spring' | 'summer' | 'fall' | 'winter'

export const SEASONS: Season[] = ['spring', 'summer', 'fall', 'winter']

export type Pattern =
  | 'solid'
  | 'striped'
  | 'floral'
  | 'plaid'
  | 'polka-dot'
  | 'animal'
  | 'graphic'
  | 'other'

export const PATTERNS: Pattern[] = [
  'solid',
  'striped',
  'floral',
  'plaid',
  'polka-dot',
  'animal',
  'graphic',
  'other',
]

/** 1 = most casual (leggings), 5 = most formal (gown). */
export type Formality = 1 | 2 | 3 | 4 | 5

export const FORMALITY_LABELS: Record<Formality, string> = {
  1: 'Very casual',
  2: 'Casual',
  3: 'Smart casual',
  4: 'Dressy',
  5: 'Formal',
}

export interface Occasion {
  id: string
  name: string
  emoji: string
  /** Formality range that suits this occasion, inclusive. */
  formality: [Formality, Formality]
  order: number
  builtIn?: boolean
}

export interface Item {
  id: string
  name: string
  categoryId: string
  /** Dominant colors pulled from the photo, as hex. First entry is primary. */
  colors: string[]
  pattern: Pattern
  formality: Formality
  seasons: Season[]
  /** Occasion ids this item is explicitly good for. Empty = let formality decide. */
  occasions: string[]
  cost?: number
  brand?: string
  notes?: string
  favorite: boolean
  archived: boolean
  imageId: string
  thumbId: string
  createdAt: number
  wearCount: number
  lastWornAt?: number
}

export interface Outfit {
  id: string
  name: string
  itemIds: string[]
  occasions: string[]
  seasons: Season[]
  notes?: string
  favorite: boolean
  createdAt: number
  wearCount: number
  lastWornAt?: number
}

export interface Inspiration {
  id: string
  title: string
  notes?: string
  occasions: string[]
  sourceUrl?: string
  /** Items in your closet that could help recreate this look. */
  linkedItemIds: string[]
  imageId: string
  thumbId: string
  createdAt: number
}

export interface WearLog {
  /** YYYY-MM-DD in local time — one entry per day. */
  date: string
  outfitId?: string
  itemIds: string[]
  notes?: string
}

export type ThemeMode = 'light' | 'dark' | 'system'

export interface Settings {
  theme: ThemeMode
  categories: Category[]
  occasions: Occasion[]
  lastBackupAt?: number
  /** Nudge to export a backup after this many days. 0 disables the nudge. */
  backupReminderDays: number
  currency: string
}
