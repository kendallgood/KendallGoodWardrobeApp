import { useMemo, useState } from 'react'
import type { Item, Season } from '../types'
import { SEASONS } from '../types'
import { colorName } from '../lib/color'
import { useStore } from '../store'
import { Photo } from '../components/Photo'
import { Chip, Empty, FilePicker } from '../components/ui'
import { ItemDetailSheet } from './ItemDetail'

export function ItemTile({
  item,
  selected,
  onClick,
  showLabel = true,
}: {
  item: Item
  selected?: boolean
  onClick?: () => void
  showLabel?: boolean
}) {
  const { categoryById, settings } = useStore()
  return (
    <button className={`tile${selected ? ' selected' : ''}`} onClick={onClick} type="button">
      <span className="frame">
        <Photo id={item.thumbId} alt={item.name} />
        {selected ? <span className="check">✓</span> : null}
        {item.favorite && !selected ? (
          <span className="fav" aria-label="Favorite">
            ★
          </span>
        ) : null}
      </span>
      {showLabel ? (
        <>
          <span className="label">{item.name}</span>
          <span className="sublabel">
            {categoryById(item.categoryId)?.name ?? 'Uncategorized'}
            {item.cost != null ? ` · ${settings.currency}${item.cost.toFixed(0)}` : ''}
          </span>
        </>
      ) : null}
    </button>
  )
}

export function ClosetScreen({ onAddFiles }: { onAddFiles: (files: File[]) => void }) {
  const { items, categories } = useStore()
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [season, setSeason] = useState<Season | null>(null)
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [open, setOpen] = useState<Item | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((i) => {
      if (!showArchived && i.archived) return false
      if (showArchived && !i.archived) return false
      if (categoryId && i.categoryId !== categoryId) return false
      if (season && i.seasons.length && !i.seasons.includes(season)) return false
      if (favoritesOnly && !i.favorite) return false
      if (!q) return true
      const haystack = [
        i.name,
        i.brand ?? '',
        i.notes ?? '',
        ...i.colors.map(colorName),
        categories.find((c) => c.id === i.categoryId)?.name ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [items, query, categoryId, season, favoritesOnly, showArchived, categories])

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const i of items) if (!i.archived) map.set(i.categoryId, (map.get(i.categoryId) ?? 0) + 1)
    return map
  }, [items])

  const active = items.filter((i) => !i.archived).length
  const archivedCount = items.length - active

  // The live item, so edits made in the sheet show immediately.
  const openItem = open ? items.find((i) => i.id === open.id) ?? null : null

  if (!items.length)
    return (
      <div className="screen">
        <Empty
          art="🧺"
          title="Your closet is empty"
          body="Add photos of the pieces you own. Snap them on a bed or a plain wall and the app will cut out the background for you."
          action={
            <FilePicker multiple onFiles={onAddFiles}>
              Add your first pieces
            </FilePicker>
          }
        />
      </div>
    )

  return (
    <div className="screen">
      <div className="searchbar" style={{ marginBottom: 12 }}>
        <span className="glyph" aria-hidden>
          🔍
        </span>
        <input
          type="search"
          value={query}
          placeholder="Search your closet"
          aria-label="Search your closet"
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="chips scroll" style={{ marginBottom: 10 }}>
        <Chip active={!categoryId} onClick={() => setCategoryId(null)}>
          All · {active}
        </Chip>
        {categories.map((c) => (
          <Chip
            key={c.id}
            active={categoryId === c.id}
            onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}
          >
            <span aria-hidden>{c.emoji}</span>
            {c.name} · {counts.get(c.id) ?? 0}
          </Chip>
        ))}
      </div>

      <div className="chips scroll" style={{ marginBottom: 16 }}>
        {SEASONS.map((s) => (
          <Chip
            key={s}
            tone="sage"
            active={season === s}
            onClick={() => setSeason(season === s ? null : s)}
          >
            {s[0].toUpperCase() + s.slice(1)}
          </Chip>
        ))}
        <Chip active={favoritesOnly} onClick={() => setFavoritesOnly((v) => !v)}>
          ★ Favorites
        </Chip>
        {archivedCount ? (
          <Chip active={showArchived} onClick={() => setShowArchived((v) => !v)}>
            Archived · {archivedCount}
          </Chip>
        ) : null}
      </div>

      {filtered.length ? (
        <div className="grid">
          {filtered.map((item) => (
            <ItemTile key={item.id} item={item} onClick={() => setOpen(item)} />
          ))}
        </div>
      ) : (
        <Empty
          art="🔎"
          title="Nothing matches"
          body="Try clearing a filter or searching for something else."
          action={
            <button
              className="btn"
              onClick={() => {
                setQuery('')
                setCategoryId(null)
                setSeason(null)
                setFavoritesOnly(false)
                setShowArchived(false)
              }}
            >
              Clear filters
            </button>
          }
        />
      )}

      {openItem ? <ItemDetailSheet item={openItem} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
