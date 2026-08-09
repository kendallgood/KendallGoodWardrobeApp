import { useState } from 'react'
import type { Formality, Item, Pattern, Season } from '../types'
import { FORMALITY_LABELS, PATTERNS, SEASONS } from '../types'
import { COLOR_PALETTE, colorName, contrastText } from '../lib/color'
import { useStore } from '../store'
import { Chip } from './ui'

const SEASON_EMOJI: Record<Season, string> = {
  spring: '🌷',
  summer: '☀️',
  fall: '🍂',
  winter: '❄️',
}

export type ItemDraft = Pick<
  Item,
  | 'name'
  | 'categoryId'
  | 'colors'
  | 'pattern'
  | 'formality'
  | 'seasons'
  | 'occasions'
  | 'cost'
  | 'brand'
  | 'notes'
>

export function suggestName(draft: Pick<ItemDraft, 'colors' | 'categoryId'>, categoryName: string) {
  const singular = categoryName
    .replace(/ies$/i, 'y')
    .replace(/(s|x|z|ch|sh)es$/i, '$1')
    .replace(/([^s])s$/i, '$1')
  const color = draft.colors[0] ? colorName(draft.colors[0]) : ''
  return `${color} ${singular}`.trim()
}

interface Props {
  draft: ItemDraft
  onChange: (patch: Partial<ItemDraft>) => void
  /** Show the less-used fields (brand, notes) expanded from the start. */
  expandedDetails?: boolean
}

export function ItemFields({ draft, onChange, expandedDetails = false }: Props) {
  const { categories, occasions, settings } = useStore()
  const [showDetails, setShowDetails] = useState(expandedDetails)
  const [editingColors, setEditingColors] = useState(false)

  const toggleIn = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value]

  return (
    <>
      <div className="field">
        <span className="field-label">Category</span>
        <div className="chips">
          {categories.map((c) => (
            <Chip
              key={c.id}
              active={draft.categoryId === c.id}
              onClick={() => {
                const patch: Partial<ItemDraft> = { categoryId: c.id }
                // Keep an untouched auto-name in sync with the category.
                const prev = categories.find((x) => x.id === draft.categoryId)
                if (!draft.name || (prev && draft.name === suggestName(draft, prev.name)))
                  patch.name = suggestName({ ...draft, categoryId: c.id }, c.name)
                onChange(patch)
              }}
            >
              <span aria-hidden>{c.emoji}</span>
              {c.name}
            </Chip>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="item-name">Name</label>
        <input
          id="item-name"
          type="text"
          value={draft.name}
          placeholder="Navy blouse"
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>

      <div className="field">
        <div className="spread" style={{ marginBottom: 7 }}>
          <span className="field-label" style={{ margin: 0 }}>
            Colors — picked from the photo
          </span>
          <button className="btn ghost sm" onClick={() => setEditingColors((v) => !v)}>
            {editingColors ? 'Done' : 'Change'}
          </button>
        </div>
        <div className="chips">
          {draft.colors.map((hex, idx) => (
            <span
              key={`${hex}-${idx}`}
              className="chip"
              style={{
                background: hex,
                color: contrastText(hex),
                borderColor: 'rgba(0,0,0,.15)',
              }}
            >
              {colorName(hex)}
              {editingColors && draft.colors.length > 1 ? (
                <button
                  aria-label={`Remove ${colorName(hex)}`}
                  onClick={() => onChange({ colors: draft.colors.filter((_, i) => i !== idx) })}
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: 15,
                  }}
                >
                  ✕
                </button>
              ) : null}
            </span>
          ))}
          {!draft.colors.length ? <span className="faint">No colors detected</span> : null}
        </div>
        {editingColors ? (
          <div className="chips" style={{ marginTop: 10 }}>
            {COLOR_PALETTE.map((c) => (
              <button
                key={c.name}
                className="chip"
                title={c.name}
                onClick={() =>
                  onChange({
                    colors: draft.colors.includes(c.hex)
                      ? draft.colors
                      : [...draft.colors, c.hex].slice(0, 4),
                  })
                }
              >
                <span className="dot" style={{ background: c.hex }} />
                {c.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="field">
        <span className="field-label">Season</span>
        <div className="chips">
          {SEASONS.map((s) => (
            <Chip
              key={s}
              tone="sage"
              active={draft.seasons.includes(s)}
              onClick={() => onChange({ seasons: toggleIn(draft.seasons, s) })}
            >
              <span aria-hidden>{SEASON_EMOJI[s]}</span>
              {s[0].toUpperCase() + s.slice(1)}
            </Chip>
          ))}
        </div>
        <p className="faint" style={{ marginTop: 6 }}>
          Leave empty for year-round.
        </p>
      </div>

      <div className="field">
        <span className="field-label">How dressy?</span>
        <div className="chips">
          {([1, 2, 3, 4, 5] as Formality[]).map((f) => (
            <Chip key={f} active={draft.formality === f} onClick={() => onChange({ formality: f })}>
              {FORMALITY_LABELS[f]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Pattern</span>
        <div className="chips">
          {PATTERNS.map((p: Pattern) => (
            <Chip key={p} active={draft.pattern === p} onClick={() => onChange({ pattern: p })}>
              {p === 'polka-dot' ? 'Polka dot' : p[0].toUpperCase() + p.slice(1)}
            </Chip>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Good for (optional)</span>
        <div className="chips">
          {occasions.map((o) => (
            <Chip
              key={o.id}
              active={draft.occasions.includes(o.id)}
              onClick={() => onChange({ occasions: toggleIn(draft.occasions, o.id) })}
            >
              <span aria-hidden>{o.emoji}</span>
              {o.name}
            </Chip>
          ))}
        </div>
        <p className="faint" style={{ marginTop: 6 }}>
          Pick nothing and the app decides from how dressy the piece is.
        </p>
      </div>

      {!showDetails ? (
        <button className="btn ghost block" onClick={() => setShowDetails(true)}>
          + Cost, brand and notes
        </button>
      ) : (
        <>
          <div className="field">
            <label htmlFor="item-cost">Cost</label>
            <div className="row">
              <span className="muted" style={{ fontSize: 18 }}>
                {settings.currency}
              </span>
              <input
                id="item-cost"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                value={draft.cost ?? ''}
                onChange={(e) =>
                  onChange({ cost: e.target.value === '' ? undefined : Number(e.target.value) })
                }
              />
            </div>
            <p className="faint" style={{ marginTop: 6 }}>
              Used for cost-per-wear in Insights.
            </p>
          </div>
          <div className="field">
            <label htmlFor="item-brand">Brand</label>
            <input
              id="item-brand"
              type="text"
              value={draft.brand ?? ''}
              onChange={(e) => onChange({ brand: e.target.value || undefined })}
            />
          </div>
          <div className="field">
            <label htmlFor="item-notes">Notes</label>
            <textarea
              id="item-notes"
              value={draft.notes ?? ''}
              placeholder="Runs small, dry clean only…"
              onChange={(e) => onChange({ notes: e.target.value || undefined })}
            />
          </div>
        </>
      )}
    </>
  )
}
