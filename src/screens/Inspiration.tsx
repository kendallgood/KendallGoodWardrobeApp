import { useMemo, useState } from 'react'
import type { Inspiration } from '../types'
import { putImage, uid } from '../lib/db'
import { processInspirationPhoto } from '../lib/image'
import { useStore } from '../store'
import { Photo, forgetImage, useImageUrl } from '../components/Photo'
import { Chip, ConfirmSheet, Empty, FilePicker, Sheet, useToast } from '../components/ui'
import { ItemTile } from './Closet'

/** Turn picked files into inspiration records. Backgrounds are kept — these are whole looks. */
export async function saveInspirationFiles(
  files: File[],
  save: (i: Inspiration) => Promise<void>,
): Promise<number> {
  let saved = 0
  for (const file of files) {
    const { full, thumb } = await processInspirationPhoto(file)
    const imageId = uid('ins-')
    const thumbId = uid('inst-')
    await putImage(imageId, full)
    await putImage(thumbId, thumb)
    await save({
      id: uid('insp-'),
      title: '',
      occasions: [],
      linkedItemIds: [],
      imageId,
      thumbId,
      createdAt: Date.now(),
    })
    saved++
  }
  return saved
}

function InspirationDetail({ inspo, onClose }: { inspo: Inspiration; onClose: () => void }) {
  const { items, categories, occasions, saveInspiration, deleteInspiration } = useStore()
  const toast = useToast()
  const url = useImageUrl(inspo.imageId)
  const [editing, setEditing] = useState(!inspo.title)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [title, setTitle] = useState(inspo.title)
  const [notes, setNotes] = useState(inspo.notes ?? '')
  const [sourceUrl, setSourceUrl] = useState(inspo.sourceUrl ?? '')
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>(inspo.occasions)
  const [linked, setLinked] = useState<string[]>(inspo.linkedItemIds)
  const [pickerCategory, setPickerCategory] = useState(categories[0]?.id ?? '')

  const linkedItems = linked
    .map((id) => items.find((i) => i.id === id))
    .filter(Boolean) as NonNullable<(typeof items)[number]>[]

  const pool = items.filter((i) => !i.archived && i.categoryId === pickerCategory)

  const save = async () => {
    await saveInspiration({
      ...inspo,
      title: title.trim(),
      notes: notes.trim() || undefined,
      sourceUrl: sourceUrl.trim() || undefined,
      occasions: selectedOccasions,
      linkedItemIds: linked,
    })
    setEditing(false)
    toast('Saved')
  }

  const remove = async () => {
    forgetImage(inspo.imageId)
    forgetImage(inspo.thumbId)
    await deleteInspiration(inspo.id)
    toast('Removed')
    onClose()
  }

  if (confirmDelete)
    return (
      <ConfirmSheet
        title="Delete this inspiration?"
        body="The photo will be removed. Your closet is not affected."
        confirmLabel="Delete"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    )

  return (
    <Sheet
      title={inspo.title || 'Inspiration'}
      onClose={onClose}
      footer={
        editing ? (
          <>
            <button className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="btn primary" onClick={() => void save()}>
              Save
            </button>
          </>
        ) : (
          <>
            <button className="btn danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
            <button className="btn primary" onClick={() => setEditing(true)}>
              Edit
            </button>
          </>
        )
      }
    >
      {url ? (
        <img
          src={url}
          alt={inspo.title || 'Outfit inspiration'}
          style={{
            width: '100%',
            borderRadius: 'var(--r-lg)',
            marginBottom: 16,
            border: '1px solid var(--line)',
          }}
        />
      ) : null}

      {editing ? (
        <>
          <div className="field">
            <label htmlFor="inspo-title">Title</label>
            <input
              id="inspo-title"
              type="text"
              value={title}
              placeholder="Camel coat + white sneakers"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <span className="field-label">Wear it for</span>
            <div className="chips">
              {occasions.map((o) => (
                <Chip
                  key={o.id}
                  active={selectedOccasions.includes(o.id)}
                  onClick={() =>
                    setSelectedOccasions((prev) =>
                      prev.includes(o.id) ? prev.filter((x) => x !== o.id) : [...prev, o.id],
                    )
                  }
                >
                  <span aria-hidden>{o.emoji}</span>
                  {o.name}
                </Chip>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="inspo-notes">What I like about it</label>
            <textarea
              id="inspo-notes"
              value={notes}
              placeholder="The proportions — long coat over a short skirt."
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="inspo-source">Where it's from (optional)</label>
            <input
              id="inspo-source"
              type="url"
              value={sourceUrl}
              placeholder="https://…"
              onChange={(e) => setSourceUrl(e.target.value)}
            />
          </div>

          <div className="divider" />

          <div className="field">
            <span className="field-label">
              Pieces I own that could recreate this {linked.length ? `· ${linked.length}` : ''}
            </span>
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
                  <ItemTile
                    key={item.id}
                    item={item}
                    selected={linked.includes(item.id)}
                    showLabel={false}
                    onClick={() =>
                      setLinked((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((x) => x !== item.id)
                          : [...prev, item.id],
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="faint">Nothing in this category yet.</p>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="row wrap" style={{ marginBottom: 12 }}>
            {inspo.occasions.map((id) => {
              const o = occasions.find((x) => x.id === id)
              return o ? (
                <span key={id} className="pill-stat">
                  {o.emoji} {o.name}
                </span>
              ) : null
            })}
          </div>
          {inspo.notes ? <p className="muted">{inspo.notes}</p> : null}
          {inspo.sourceUrl ? (
            <p>
              <a href={inspo.sourceUrl} target="_blank" rel="noreferrer noopener">
                Open the original
              </a>
            </p>
          ) : null}
          {linkedItems.length ? (
            <div className="field">
              <span className="field-label">You already own</span>
              <div className="grid">
                {linkedItems.map((item) => (
                  <ItemTile key={item.id} item={item} />
                ))}
              </div>
            </div>
          ) : (
            <p className="faint">
              No pieces linked yet. Tap Edit to connect this look to things in your closet.
            </p>
          )}
        </>
      )}
    </Sheet>
  )
}

export function InspirationScreen({ onAddFiles }: { onAddFiles: (files: File[]) => void }) {
  const { inspiration, occasions } = useStore()
  const [open, setOpen] = useState<Inspiration | null>(null)
  const [filter, setFilter] = useState<string | null>(null)

  const visible = useMemo(
    () => (filter ? inspiration.filter((i) => i.occasions.includes(filter)) : inspiration),
    [inspiration, filter],
  )

  const liveOpen = open ? inspiration.find((i) => i.id === open.id) ?? null : null

  if (!inspiration.length)
    return (
      <div className="screen">
        <Empty
          art="📌"
          title="Your inspiration board"
          body="Save photos of outfits you love — from Pinterest, a magazine, or a day you nailed it — and link them to pieces you already own."
          action={
            <FilePicker multiple onFiles={onAddFiles}>
              Add inspiration
            </FilePicker>
          }
        />
      </div>
    )

  return (
    <div className="screen">
      <div className="chips scroll" style={{ marginBottom: 14 }}>
        <Chip active={!filter} onClick={() => setFilter(null)}>
          All · {inspiration.length}
        </Chip>
        {occasions
          .filter((o) => inspiration.some((i) => i.occasions.includes(o.id)))
          .map((o) => (
            <Chip
              key={o.id}
              active={filter === o.id}
              onClick={() => setFilter(filter === o.id ? null : o.id)}
            >
              <span aria-hidden>{o.emoji}</span>
              {o.name}
            </Chip>
          ))}
      </div>

      <div className="grid lg">
        {visible.map((i) => (
          <button key={i.id} className="tile" onClick={() => setOpen(i)} type="button">
            <span className="frame cover">
              <Photo id={i.thumbId} alt={i.title || 'Outfit inspiration'} fallback="📌" />
            </span>
            <span className="label">{i.title || 'Untitled look'}</span>
            {i.linkedItemIds.length ? (
              <span className="sublabel">{i.linkedItemIds.length} pieces linked</span>
            ) : null}
          </button>
        ))}
      </div>

      {liveOpen ? <InspirationDetail inspo={liveOpen} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
