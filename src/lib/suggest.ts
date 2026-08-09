import type { Category, Item, Occasion, Season, Slot } from '../types'
import { paletteScore } from './color'

export interface SuggestOptions {
  occasion?: Occasion
  season?: Season
  /** Include a coat/jacket layer. */
  includeOuterwear: boolean
  includeBag: boolean
  includeAccessories: boolean
  /** Skip items worn within this many days. 0 disables the check. */
  avoidRecentDays: number
  favoritesOnly: boolean
}

export interface Suggestion {
  itemIds: string[]
  score: number
  /** Short human explanations of why this combination was picked. */
  reasons: string[]
}

const DAY = 86_400_000

function slotOf(item: Item, categories: Category[]): Slot | undefined {
  return categories.find((c) => c.id === item.categoryId)?.slot
}

function suitsOccasion(item: Item, occasion?: Occasion): boolean {
  if (!occasion) return true
  // An explicit tag on the item is the strongest signal, in both directions:
  // tagged for this occasion = always eligible; tagged only for others = out.
  if (item.occasions.length) return item.occasions.includes(occasion.id)
  const [lo, hi] = occasion.formality
  return item.formality >= lo - 1 && item.formality <= hi + 1
}

function suitsSeason(item: Item, season?: Season): boolean {
  if (!season) return true
  if (!item.seasons.length) return true // untagged items are treated as year-round
  return item.seasons.includes(season)
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Cap a candidate pool so combination counts stay bounded on a big closet. */
function sample<T>(arr: T[], n: number): T[] {
  return arr.length <= n ? arr : shuffle(arr).slice(0, n)
}

function formalityFit(items: Item[], occasion?: Occasion): number {
  if (!items.length) return 0
  let score = 1
  if (occasion) {
    const [lo, hi] = occasion.formality
    for (const it of items) {
      const over = Math.max(0, it.formality - hi, lo - it.formality)
      score -= over * 0.14
    }
  }
  // An outfit should hang together — sneakers under a gown reads as a mistake.
  const levels = items.map((i) => i.formality)
  const spread = Math.max(...levels) - Math.min(...levels)
  if (spread >= 3) score -= 0.28
  else if (spread === 2) score -= 0.1
  return Math.max(0, score)
}

function patternFit(items: Item[]): number {
  const busy = items.filter((i) => i.pattern !== 'solid')
  if (busy.length <= 1) return 1
  if (busy.length === 2) return 0.72
  return 0.4
}

function freshness(items: Item[], avoidRecentDays: number): number {
  if (!avoidRecentDays) return 1
  const now = Date.now()
  let score = 1
  for (const it of items) {
    if (!it.lastWornAt) continue
    const days = (now - it.lastWornAt) / DAY
    if (days < avoidRecentDays) score -= 0.35 * (1 - days / avoidRecentDays)
  }
  return Math.max(0, score)
}

function scoreOutfit(items: Item[], opts: SuggestOptions): { score: number; reasons: string[] } {
  const palette = paletteScore(items.map((i) => i.colors))
  const formal = formalityFit(items, opts.occasion)
  const pattern = patternFit(items)
  const fresh = freshness(items, opts.avoidRecentDays)
  const favorites = items.filter((i) => i.favorite).length / items.length

  const score =
    palette * 0.38 + formal * 0.3 + pattern * 0.14 + fresh * 0.12 + favorites * 0.06

  const reasons: string[] = []
  if (palette >= 0.85) reasons.push('Colors work well together')
  else if (palette >= 0.7) reasons.push('Colors are a safe match')
  if (formal >= 0.95 && opts.occasion) reasons.push(`Dressed right for ${opts.occasion.name}`)
  if (pattern === 1 && items.some((i) => i.pattern !== 'solid'))
    reasons.push('One pattern, rest solid')
  if (fresh === 1 && opts.avoidRecentDays) reasons.push('Nothing worn recently')
  if (favorites > 0.3) reasons.push('Includes favorites')
  return { score, reasons }
}

/**
 * Build outfit suggestions from the closet.
 *
 * Bases are either a dress or a top+bottom pair; shoes are added when any are
 * available, and layers/bag/accessories are optional extras. Every combination
 * in the (capped) candidate space is scored, then the best are returned with
 * light shuffling so repeated taps do not always give the same answer.
 */
export function suggestOutfits(
  items: Item[],
  categories: Category[],
  opts: SuggestOptions,
  count = 6,
): Suggestion[] {
  const eligible = items.filter(
    (i) =>
      !i.archived &&
      suitsOccasion(i, opts.occasion) &&
      suitsSeason(i, opts.season) &&
      (!opts.favoritesOnly || i.favorite),
  )

  const bySlot = new Map<Slot, Item[]>()
  for (const it of eligible) {
    const s = slotOf(it, categories)
    if (!s) continue
    const list = bySlot.get(s)
    if (list) list.push(it)
    else bySlot.set(s, [it])
  }

  const tops = sample(bySlot.get('top') ?? [], 26)
  const bottoms = sample(bySlot.get('bottom') ?? [], 26)
  const dresses = sample(bySlot.get('dress') ?? [], 20)
  const shoes = sample(bySlot.get('shoes') ?? [], 14)
  const outer = sample(bySlot.get('outerwear') ?? [], 10)
  const bags = sample(bySlot.get('bag') ?? [], 10)
  const extras = sample([...(bySlot.get('accessory') ?? []), ...(bySlot.get('jewelry') ?? [])], 12)

  const bases: Item[][] = []
  for (const t of tops) for (const b of bottoms) bases.push([t, b])
  for (const d of dresses) bases.push([d])
  if (!bases.length) return []

  const results: Suggestion[] = []
  for (const base of shuffle(bases).slice(0, 700)) {
    const shoeOptions = shoes.length ? shoes : [null]
    for (const shoe of shoeOptions) {
      const core = shoe ? [...base, shoe] : base
      const { score, reasons } = scoreOutfit(core, opts)
      results.push({ itemIds: core.map((i) => i.id), score, reasons })
    }
  }

  results.sort((a, b) => b.score - a.score)

  // Keep the field varied: no single garment may anchor more than two picks.
  const chosen: Suggestion[] = []
  const usage = new Map<string, number>()
  for (const r of results) {
    if (chosen.length >= count) break
    if (r.itemIds.some((id) => (usage.get(id) ?? 0) >= 2)) continue
    chosen.push(r)
    for (const id of r.itemIds) usage.set(id, (usage.get(id) ?? 0) + 1)
  }

  // A small closet can't satisfy that cap. Rather than show two ideas when six
  // real combinations exist, top up with the best of what the cap rejected.
  if (chosen.length < count) {
    const taken = new Set(chosen.map((c) => c.itemIds.join('|')))
    for (const r of results) {
      if (chosen.length >= count) break
      const key = r.itemIds.join('|')
      if (taken.has(key)) continue
      taken.add(key)
      chosen.push(r)
    }
  }

  const byId = new Map(items.map((i) => [i.id, i]))
  return chosen.map((sug) => {
    const picked = sug.itemIds.map((id) => byId.get(id)!).filter(Boolean)
    const ids = [...sug.itemIds]

    const addBest = (pool: Item[]) => {
      if (!pool.length) return
      let best: Item | null = null
      let bestScore = -1
      for (const cand of pool) {
        const s = scoreOutfit([...picked, cand], opts).score
        if (s > bestScore) {
          bestScore = s
          best = cand
        }
      }
      if (best) ids.push(best.id)
    }

    const wantsLayer =
      opts.includeOuterwear &&
      (!opts.season || opts.season === 'fall' || opts.season === 'winter')
    if (wantsLayer) addBest(outer)
    if (opts.includeBag) addBest(bags)
    if (opts.includeAccessories) addBest(extras)

    return { ...sug, itemIds: ids }
  })
}

/** Why the suggester came back empty — shown instead of a blank screen. */
export function explainEmpty(
  items: Item[],
  categories: Category[],
  opts: SuggestOptions,
): string {
  if (!items.length) return 'Your closet is empty. Add a few pieces and try again.'
  const eligible = items.filter(
    (i) => !i.archived && suitsOccasion(i, opts.occasion) && suitsSeason(i, opts.season),
  )
  if (!eligible.length) {
    return opts.occasion
      ? `Nothing in your closet matches ${opts.occasion.name}${opts.season ? ` for ${opts.season}` : ''} yet. Try clearing a filter.`
      : 'No items match these filters.'
  }
  const slots = new Set(
    eligible.map((i) => slotOf(i, categories)).filter(Boolean) as Slot[],
  )
  const hasBase = slots.has('dress') || (slots.has('top') && slots.has('bottom'))
  if (!hasBase) return 'You need a dress, or at least one top and one bottom, to build an outfit.'
  if (opts.favoritesOnly) return 'No favorites match these filters. Try turning off "favorites only".'
  return 'No combinations found. Try widening the filters.'
}
