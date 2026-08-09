import { useMemo, useState } from 'react'
import type { Item } from '../types'
import { FORMALITY_LABELS } from '../types'
import { colorName } from '../lib/color'
import { useStore } from '../store'
import { Photo, forgetImage } from '../components/Photo'
import { ItemFields, type ItemDraft } from '../components/ItemFields'
import { ConfirmSheet, Sheet, useToast } from '../components/ui'
import { todayKey } from '../lib/dates'

export function ItemDetailSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const { categories, occasions, settings, saveItem, deleteItem, wearLog, setWearLog } = useStore()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [draft, setDraft] = useState<ItemDraft>(() => ({
    name: item.name,
    categoryId: item.categoryId,
    colors: item.colors,
    pattern: item.pattern,
    formality: item.formality,
    seasons: item.seasons,
    occasions: item.occasions,
    cost: item.cost,
    brand: item.brand,
    notes: item.notes,
  }))

  const category = categories.find((c) => c.id === item.categoryId)
  const costPerWear = useMemo(() => {
    if (item.cost == null) return null
    if (!item.wearCount) return null
    return item.cost / item.wearCount
  }, [item.cost, item.wearCount])

  const wornToday = useMemo(() => {
    const today = wearLog.find((w) => w.date === todayKey())
    return !!today?.itemIds.includes(item.id)
  }, [wearLog, item.id])

  const save = async () => {
    await saveItem({ ...item, ...draft, name: draft.name.trim() || item.name })
    setEditing(false)
    toast('Saved')
  }

  const wearToday = async () => {
    const date = todayKey()
    const existing = wearLog.find((w) => w.date === date)
    const itemIds = existing ? [...new Set([...existing.itemIds, item.id])] : [item.id]
    await setWearLog({ date, outfitId: existing?.outfitId, itemIds, notes: existing?.notes })
    await saveItem({ ...item, wearCount: item.wearCount + 1, lastWornAt: Date.now() })
    toast('Logged for today')
  }

  const remove = async () => {
    forgetImage(item.imageId)
    forgetImage(item.thumbId)
    await deleteItem(item.id)
    setConfirmDelete(false)
    toast('Removed from your closet')
    onClose()
  }

  if (confirmDelete)
    return (
      <ConfirmSheet
        title="Delete this piece?"
        body={`"${item.name}" and its photo will be removed from your closet and from any saved outfits. This can't be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    )

  return (
    <Sheet
      title={editing ? 'Edit piece' : item.name}
      onClose={onClose}
      action={
        !editing ? (
          <button
            className="icon-btn"
            aria-label={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={() => void saveItem({ ...item, favorite: !item.favorite })}
          >
            {item.favorite ? '★' : '☆'}
          </button>
        ) : null
      }
      footer={
        editing ? (
          <>
            <button className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn primary" onClick={() => void save()}>
              Save changes
            </button>
          </>
        ) : (
          <>
            <button className="btn" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button className="btn primary" onClick={() => void wearToday()} disabled={wornToday}>
              {wornToday ? 'Worn today ✓' : 'I wore this today'}
            </button>
          </>
        )
      }
    >
      <div
        className="card"
        style={{
          aspectRatio: '4 / 3',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <Photo
          id={item.imageId}
          alt={item.name}
          className="detail-photo"
        />
      </div>

      {editing ? (
        <ItemFields
          draft={draft}
          expandedDetails
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        />
      ) : (
        <>
          <div className="row wrap" style={{ marginBottom: 14 }}>
            <span className="pill-stat">
              {category?.emoji} {category?.name ?? 'Uncategorized'}
            </span>
            <span className="pill-stat">{FORMALITY_LABELS[item.formality]}</span>
            {item.pattern !== 'solid' ? <span className="pill-stat">{item.pattern}</span> : null}
            {item.seasons.length ? (
              <span className="pill-stat">{item.seasons.join(' · ')}</span>
            ) : (
              <span className="pill-stat">year-round</span>
            )}
          </div>

          <div className="field">
            <span className="field-label">Colors</span>
            <div className="row wrap">
              {item.colors.map((hex) => (
                <span key={hex} className="pill-stat">
                  <span className="swatch" style={{ background: hex }} />
                  {colorName(hex)}
                </span>
              ))}
            </div>
          </div>

          {item.occasions.length ? (
            <div className="field">
              <span className="field-label">Good for</span>
              <div className="row wrap">
                {item.occasions.map((id) => {
                  const o = occasions.find((x) => x.id === id)
                  return o ? (
                    <span key={id} className="pill-stat">
                      {o.emoji} {o.name}
                    </span>
                  ) : null
                })}
              </div>
            </div>
          ) : null}

          <div className="divider" />

          <div className="row wrap">
            <span className="pill-stat">
              Worn {item.wearCount} {item.wearCount === 1 ? 'time' : 'times'}
            </span>
            {item.lastWornAt ? (
              <span className="pill-stat">
                Last {new Date(item.lastWornAt).toLocaleDateString()}
              </span>
            ) : null}
            {item.cost != null ? (
              <span className="pill-stat">
                {settings.currency}
                {item.cost.toFixed(2)}
              </span>
            ) : null}
            {costPerWear != null ? (
              <span className="pill-stat">
                {settings.currency}
                {costPerWear.toFixed(2)} per wear
              </span>
            ) : null}
          </div>

          {item.brand ? (
            <p className="muted" style={{ marginBottom: 0 }}>
              <strong>Brand:</strong> {item.brand}
            </p>
          ) : null}
          {item.notes ? <p className="muted">{item.notes}</p> : null}

          <div className="divider" />

          <button
            className="btn ghost block"
            onClick={() => void saveItem({ ...item, archived: !item.archived })}
          >
            {item.archived ? 'Bring back into rotation' : 'Archive (hide from suggestions)'}
          </button>
          <button
            className="btn danger block"
            style={{ marginTop: 10 }}
            onClick={() => setConfirmDelete(true)}
          >
            Delete this piece
          </button>
        </>
      )}
    </Sheet>
  )
}
