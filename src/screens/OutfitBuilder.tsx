import { useMemo, useState } from 'react'
import type { Outfit, Season } from '../types'
import { SEASONS } from '../types'
import { uid } from '../lib/db'
import { paletteScore } from '../lib/color'
import { useStore } from '../store'
import { Photo } from '../components/Photo'
import { Chip, Empty, Sheet, useToast } from '../components/ui'

interface Props {
  /** Existing outfit to edit, or a starting set of item ids for a new one. */
  outfit?: Outfit
  initialItemIds?: string[]
  onClose: () => void
  onSaved?: (outfit: Outfit) => void
}

export function OutfitBuilderSheet({ outfit, initialItemIds, onClose, onSaved }: Props) {
  const { items, categories, occasions, saveOutfit } = useStore()
  const toast = useToast()

  const [name, setName] = useState(outfit?.name ?? '')
  const [itemIds, setItemIds] = useState<string[]>(outfit?.itemIds ?? initialItemIds ?? [])
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>(outfit?.occasions ?? [])
  const [seasons, setSeasons] = useState<Season[]>(outfit?.seasons ?? [])
  const [notes, setNotes] = useState(outfit?.notes ?? '')
  const [pickerCategory, setPickerCategory] = useState<string>(categories[0]?.id ?? '')

  const chosen = useMemo(
    () => itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean),
    [itemIds, items],
  ) as NonNullable<ReturnType<typeof items.find>>[]

  const harmony = useMemo(
    () => (chosen.length > 1 ? paletteScore(chosen.map((i) => i.colors)) : null),
    [chosen],
  )

  const pool = useMemo(
    () => items.filter((i) => !i.archived && i.categoryId === pickerCategory),
    [items, pickerCategory],
  )

  const toggle = (id: string) =>
    setItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const autoName = () => {
    if (!chosen.length) return 'New outfit'
    const occ = occasions.find((o) => o.id === selectedOccasions[0])
    const base = chosen[0].name
    return occ ? `${occ.name}: ${base}` : base
  }

  const save = async () => {
    if (!itemIds.length) {
      toast('Add at least one piece first', { error: true })
      return
    }
    const next: Outfit = {
      id: outfit?.id ?? uid('fit-'),
      name: name.trim() || autoName(),
      itemIds,
      occasions: selectedOccasions,
      seasons,
      notes: notes.trim() || undefined,
      favorite: outfit?.favorite ?? false,
      createdAt: outfit?.createdAt ?? Date.now(),
      wearCount: outfit?.wearCount ?? 0,
      lastWornAt: outfit?.lastWornAt,
    }
    await saveOutfit(next)
    toast(outfit ? 'Outfit updated' : 'Outfit saved')
    onSaved?.(next)
    onClose()
  }

  const toggleIn = <T,>(list: T[], v: T): T[] =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v]

  return (
    <Sheet
      title={outfit ? 'Edit outfit' : 'Build an outfit'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={!itemIds.length}>
            {outfit ? 'Save changes' : 'Save outfit'}
          </button>
        </>
      }
    >
      <div className="field">
        <span className="field-label">
          The look {chosen.length ? `· ${chosen.length} pieces` : ''}
        </span>
        {chosen.length ? (
          <>
            <div className="collage hero">
              {chosen.map((item) => (
                <button
                  key={item.id}
                  className="cell"
                  onClick={() => toggle(item.id)}
                  title={`Remove ${item.name}`}
                  style={{ border: 0, cursor: 'pointer', position: 'relative' }}
                >
                  <Photo id={item.thumbId} alt={item.name} />
                  <span
                    aria-hidden
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      width: 20,
                      height: 20,
                      borderRadius: 999,
                      background: 'var(--card)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 11,
                    }}
                  >
                    ✕
                  </span>
                </button>
              ))}
            </div>
            {harmony != null ? (
              <p className="faint" style={{ marginTop: 8 }}>
                {harmony >= 0.85
                  ? '🎨 These colors sit together nicely.'
                  : harmony >= 0.65
                    ? '🎨 A safe color mix.'
                    : '🎨 Bold color mix — check it in the mirror.'}
              </p>
            ) : null}
          </>
        ) : (
          <div className="card" style={{ padding: 20, textAlign: 'center' }}>
            <p className="muted" style={{ margin: 0 }}>
              Tap pieces below to build your look.
            </p>
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor="outfit-name">Name</label>
        <input
          id="outfit-name"
          type="text"
          value={name}
          placeholder={autoName()}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="field">
        <span className="field-label">Wear it for</span>
        <div className="chips">
          {occasions.map((o) => (
            <Chip
              key={o.id}
              active={selectedOccasions.includes(o.id)}
              onClick={() => setSelectedOccasions((prev) => toggleIn(prev, o.id))}
            >
              <span aria-hidden>{o.emoji}</span>
              {o.name}
            </Chip>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Season</span>
        <div className="chips">
          {SEASONS.map((s) => (
            <Chip
              key={s}
              tone="sage"
              active={seasons.includes(s)}
              onClick={() => setSeasons((prev) => toggleIn(prev, s))}
            >
              {s[0].toUpperCase() + s.slice(1)}
            </Chip>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="outfit-notes">Notes</label>
        <textarea
          id="outfit-notes"
          value={notes}
          placeholder="Wear the gold hoops with this…"
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="divider" />

      <div className="field">
        <span className="field-label">Add from your closet</span>
        <div className="chips scroll" style={{ marginBottom: 12 }}>
          {categories.map((c) => (
            <Chip
              key={c.id}
              active={pickerCategory === c.id}
              onClick={() => setPickerCategory(c.id)}
            >
              <span aria-hidden>{c.emoji}</span>
              {c.name}
            </Chip>
          ))}
        </div>
        {pool.length ? (
          <div className="grid">
            {pool.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`tile${itemIds.includes(item.id) ? ' selected' : ''}`}
                onClick={() => toggle(item.id)}
              >
                <span className="frame">
                  <Photo id={item.thumbId} alt={item.name} />
                  {itemIds.includes(item.id) ? <span className="check">✓</span> : null}
                </span>
                <span className="label">{item.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <Empty
            art="👕"
            title="Nothing here yet"
            body="Add pieces in this category from the Closet tab, then come back."
          />
        )}
      </div>
    </Sheet>
  )
}
