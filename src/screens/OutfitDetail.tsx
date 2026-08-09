import { useState } from 'react'
import type { Outfit } from '../types'
import { useStore } from '../store'
import { Photo } from '../components/Photo'
import { ConfirmSheet, Sheet, useToast } from '../components/ui'
import { todayKey } from '../lib/dates'
import { OutfitBuilderSheet } from './OutfitBuilder'

export function OutfitDetailSheet({ outfit, onClose }: { outfit: Outfit; onClose: () => void }) {
  const { items, occasions, saveOutfit, deleteOutfit, saveItem, wearLog, setWearLog } = useStore()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const pieces = outfit.itemIds
    .map((id) => items.find((i) => i.id === id))
    .filter(Boolean) as NonNullable<(typeof items)[number]>[]

  const wornToday = wearLog.find((w) => w.date === todayKey())?.outfitId === outfit.id

  const wearToday = async () => {
    const date = todayKey()
    const existing = wearLog.find((w) => w.date === date)
    await setWearLog({
      date,
      outfitId: outfit.id,
      itemIds: [...new Set([...(existing?.itemIds ?? []), ...outfit.itemIds])],
      notes: existing?.notes,
    })
    const now = Date.now()
    await saveOutfit({ ...outfit, wearCount: outfit.wearCount + 1, lastWornAt: now })
    for (const item of pieces)
      await saveItem({ ...item, wearCount: item.wearCount + 1, lastWornAt: now })
    toast('Logged for today')
  }

  const remove = async () => {
    await deleteOutfit(outfit.id)
    toast('Outfit deleted')
    onClose()
  }

  if (editing)
    return (
      <OutfitBuilderSheet outfit={outfit} onClose={() => setEditing(false)} />
    )

  if (confirmDelete)
    return (
      <ConfirmSheet
        title="Delete this outfit?"
        body={`"${outfit.name}" will be removed. The individual pieces stay in your closet.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    )

  return (
    <Sheet
      title={outfit.name}
      onClose={onClose}
      action={
        <button
          className="icon-btn"
          aria-label={outfit.favorite ? 'Remove from favorites' : 'Add to favorites'}
          onClick={() => void saveOutfit({ ...outfit, favorite: !outfit.favorite })}
        >
          {outfit.favorite ? '★' : '☆'}
        </button>
      }
      footer={
        <>
          <button className="btn" onClick={() => setEditing(true)}>
            Edit
          </button>
          <button className="btn primary" onClick={() => void wearToday()} disabled={wornToday}>
            {wornToday ? 'Worn today ✓' : 'I wore this today'}
          </button>
        </>
      }
    >
      <div className="collage hero" style={{ marginBottom: 16 }}>
        {pieces.map((item) => (
          <span key={item.id} className="cell">
            <Photo id={item.thumbId} alt={item.name} />
          </span>
        ))}
      </div>

      <div className="row wrap" style={{ marginBottom: 14 }}>
        {outfit.occasions.map((id) => {
          const o = occasions.find((x) => x.id === id)
          return o ? (
            <span key={id} className="pill-stat">
              {o.emoji} {o.name}
            </span>
          ) : null
        })}
        {outfit.seasons.map((s) => (
          <span key={s} className="pill-stat">
            {s}
          </span>
        ))}
        <span className="pill-stat">
          Worn {outfit.wearCount} {outfit.wearCount === 1 ? 'time' : 'times'}
        </span>
      </div>

      {outfit.notes ? <p className="muted">{outfit.notes}</p> : null}

      <div className="field">
        <span className="field-label">Pieces</span>
        <div className="stack">
          {pieces.map((item) => (
            <div key={item.id} className="row">
              <span className="swatch" style={{ background: item.colors[0] ?? '#ccc' }} />
              <span className="grow">{item.name}</span>
            </div>
          ))}
          {pieces.length !== outfit.itemIds.length ? (
            <p className="faint">Some pieces in this outfit are no longer in your closet.</p>
          ) : null}
        </div>
      </div>

      <div className="divider" />

      <button className="btn danger block" onClick={() => setConfirmDelete(true)}>
        Delete this outfit
      </button>
    </Sheet>
  )
}
