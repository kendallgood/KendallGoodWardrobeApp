import { useEffect, useRef, useState } from 'react'
import type { Category, Occasion, Slot, ThemeMode } from '../types'
import { EMOJI_CHOICES } from '../lib/defaults'
import { clear, estimateUsage, STORES, uid } from '../lib/db'
import { downloadBlob, exportBackup, restoreBackup, type RestoreSummary } from '../lib/backup'
import { useStore } from '../store'
import { Chip, ConfirmSheet, Sheet, Toggle, useToast } from '../components/ui'

const SLOTS: { id: Slot; label: string }[] = [
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'dress', label: 'Dress / one-piece' },
  { id: 'outerwear', label: 'Layer' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'bag', label: 'Bag' },
  { id: 'accessory', label: 'Accessory' },
  { id: 'jewelry', label: 'Jewelry' },
]

function CategoryEditor({ onClose }: { onClose: () => void }) {
  const { categories, items, updateSettings } = useStore()
  const toast = useToast()
  const [list, setList] = useState<Category[]>(categories)
  const [newName, setNewName] = useState('')
  const [newSlot, setNewSlot] = useState<Slot>('accessory')
  const [newEmoji, setNewEmoji] = useState('👚')

  const save = async () => {
    await updateSettings({ categories: list.map((c, i) => ({ ...c, order: i })) })
    toast('Categories saved')
    onClose()
  }

  const add = () => {
    if (!newName.trim()) return
    setList((prev) => [
      ...prev,
      { id: uid('cat-'), name: newName.trim(), slot: newSlot, emoji: newEmoji, order: prev.length },
    ])
    setNewName('')
  }

  const move = (index: number, delta: number) =>
    setList((prev) => {
      const next = [...prev]
      const target = index + delta
      if (target < 0 || target >= next.length) return prev
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  return (
    <Sheet
      title="Categories"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()}>
            Save
          </button>
        </>
      }
    >
      <div className="card" style={{ marginBottom: 18 }}>
        {list.map((c, i) => {
          const count = items.filter((it) => it.categoryId === c.id).length
          return (
            <div key={c.id} className="list-row" style={{ cursor: 'default' }}>
              <span style={{ fontSize: 20 }}>{c.emoji}</span>
              <span className="grow">
                <input
                  type="text"
                  value={c.name}
                  aria-label={`Name for ${c.name}`}
                  onChange={(e) =>
                    setList((prev) =>
                      prev.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  style={{ minHeight: 36, padding: '4px 10px' }}
                />
                <span className="faint">
                  {count} {count === 1 ? 'piece' : 'pieces'} · behaves as{' '}
                  {SLOTS.find((s) => s.id === c.slot)?.label.toLowerCase()}
                </span>
              </span>
              <button className="btn ghost sm" onClick={() => move(i, -1)} aria-label="Move up">
                ↑
              </button>
              <button className="btn ghost sm" onClick={() => move(i, 1)} aria-label="Move down">
                ↓
              </button>
              <button
                className="btn ghost sm"
                aria-label={`Delete ${c.name}`}
                disabled={count > 0}
                title={count > 0 ? 'Move or delete its pieces first' : 'Delete'}
                onClick={() => setList((prev) => prev.filter((x) => x.id !== c.id))}
              >
                🗑
              </button>
            </div>
          )
        })}
      </div>

      <div className="field">
        <span className="field-label">Add a category</span>
        <div className="chips" style={{ marginBottom: 10 }}>
          {EMOJI_CHOICES.slice(0, 20).map((e) => (
            <Chip key={e} active={newEmoji === e} onClick={() => setNewEmoji(e)}>
              {e}
            </Chip>
          ))}
        </div>
        <input
          type="text"
          value={newName}
          placeholder="Scarves"
          onChange={(e) => setNewName(e.target.value)}
          style={{ marginBottom: 10 }}
        />
        <div className="chips" style={{ marginBottom: 10 }}>
          {SLOTS.map((s) => (
            <Chip key={s.id} active={newSlot === s.id} onClick={() => setNewSlot(s.id)}>
              {s.label}
            </Chip>
          ))}
        </div>
        <p className="faint">
          The role tells the outfit builder how to use this category — a "Layer" is added over a
          look, an "Accessory" is optional extra.
        </p>
        <button className="btn block" onClick={add} disabled={!newName.trim()}>
          Add category
        </button>
      </div>
    </Sheet>
  )
}

function OccasionEditor({ onClose }: { onClose: () => void }) {
  const { occasions, updateSettings } = useStore()
  const toast = useToast()
  const [list, setList] = useState<Occasion[]>(occasions)
  const [newName, setNewName] = useState('')
  const [newEmoji, setNewEmoji] = useState('🎉')

  const save = async () => {
    await updateSettings({ occasions: list.map((o, i) => ({ ...o, order: i })) })
    toast('Occasions saved')
    onClose()
  }

  return (
    <Sheet
      title="Occasions"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()}>
            Save
          </button>
        </>
      }
    >
      <div className="card" style={{ marginBottom: 18 }}>
        {list.map((o) => (
          <div key={o.id} className="list-row" style={{ cursor: 'default' }}>
            <span style={{ fontSize: 20 }}>{o.emoji}</span>
            <span className="grow">
              <input
                type="text"
                value={o.name}
                aria-label={`Name for ${o.name}`}
                onChange={(e) =>
                  setList((prev) =>
                    prev.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)),
                  )
                }
                style={{ minHeight: 36, padding: '4px 10px' }}
              />
              <span className="faint">
                Dressiness {o.formality[0]}–{o.formality[1]}
              </span>
            </span>
            <button
              className="btn ghost sm"
              aria-label={`Delete ${o.name}`}
              onClick={() => setList((prev) => prev.filter((x) => x.id !== o.id))}
            >
              🗑
            </button>
          </div>
        ))}
      </div>

      <div className="field">
        <span className="field-label">Add an occasion</span>
        <div className="chips" style={{ marginBottom: 10 }}>
          {EMOJI_CHOICES.slice(16).map((e) => (
            <Chip key={e} active={newEmoji === e} onClick={() => setNewEmoji(e)}>
              {e}
            </Chip>
          ))}
        </div>
        <input
          type="text"
          value={newName}
          placeholder="Back to School Night"
          onChange={(e) => setNewName(e.target.value)}
          style={{ marginBottom: 10 }}
        />
        <button
          className="btn block"
          disabled={!newName.trim()}
          onClick={() => {
            setList((prev) => [
              ...prev,
              {
                id: uid('occ-'),
                name: newName.trim(),
                emoji: newEmoji,
                formality: [2, 4],
                order: prev.length,
              },
            ])
            setNewName('')
          }}
        >
          Add occasion
        </button>
      </div>
    </Sheet>
  )
}

export function SettingsScreen() {
  const { settings, updateSettings, items, outfits, inspiration, reloadAll } = useStore()
  const toast = useToast()
  const restoreInput = useRef<HTMLInputElement>(null)

  const [editing, setEditing] = useState<'categories' | 'occasions' | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null)
  const [pendingRestore, setPendingRestore] = useState<File | null>(null)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [summary, setSummary] = useState<RestoreSummary | null>(null)

  useEffect(() => {
    void estimateUsage().then(setUsage)
  }, [items, inspiration])

  const daysSinceBackup = settings.lastBackupAt
    ? Math.floor((Date.now() - settings.lastBackupAt) / 86_400_000)
    : null

  const backupDue =
    settings.backupReminderDays > 0 &&
    items.length > 0 &&
    (daysSinceBackup === null || daysSinceBackup >= settings.backupReminderDays)

  const doExport = async () => {
    setBusy('Packing up your wardrobe…')
    setProgress(0)
    try {
      const { blob, filename } = await exportBackup(settings, ({ done, total }) =>
        setProgress(total ? (done / total) * 100 : 0),
      )
      downloadBlob(blob, filename)
      await updateSettings({ lastBackupAt: Date.now() })
      toast('Backup saved to your downloads')
    } catch (err) {
      toast(`Backup failed: ${(err as Error).message}`, { error: true })
    } finally {
      setBusy(null)
    }
  }

  const doRestore = async (mode: 'replace' | 'merge') => {
    const file = pendingRestore
    if (!file) return
    setPendingRestore(null)
    setBusy('Restoring your wardrobe…')
    setProgress(0)
    try {
      const result = await restoreBackup(file, mode, ({ done, total }) =>
        setProgress(total ? (done / total) * 100 : 0),
      )
      await reloadAll()
      setSummary(result)
    } catch (err) {
      toast(`Restore failed: ${(err as Error).message}`, { error: true })
    } finally {
      setBusy(null)
    }
  }

  const wipeEverything = async () => {
    setConfirmWipe(false)
    setBusy('Clearing…')
    try {
      await Promise.all([
        clear(STORES.items),
        clear(STORES.outfits),
        clear(STORES.inspiration),
        clear(STORES.wearLog),
        clear(STORES.images),
      ])
      await reloadAll()
      toast('Everything cleared')
    } finally {
      setBusy(null)
    }
  }

  const mb = (n: number) => `${(n / 1_048_576).toFixed(1)} MB`

  return (
    <div className="screen">
      {backupDue ? (
        <div className="banner">
          <span aria-hidden>💾</span>
          <span>
            {daysSinceBackup === null
              ? "You haven't backed up yet. Your wardrobe lives on this device only."
              : `Your last backup was ${daysSinceBackup} days ago.`}{' '}
            Save one now so a cleared browser can't take your closet with it.
          </span>
        </div>
      ) : null}

      <div className="section">
        <div className="section-title">
          <h2>Backup</h2>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <p className="muted" style={{ marginTop: 0 }}>
            Everything stays on this device. A backup is one .zip file with your records and every
            photo — keep it in iCloud, Google Drive, or email it to yourself.
          </p>
          <button className="btn primary block" onClick={() => void doExport()} disabled={!!busy}>
            Save a backup
          </button>
          <button
            className="btn block"
            style={{ marginTop: 10 }}
            onClick={() => restoreInput.current?.click()}
            disabled={!!busy}
          >
            Restore from a backup
          </button>
          <input
            ref={restoreInput}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) setPendingRestore(file)
            }}
          />
          {settings.lastBackupAt ? (
            <p className="faint" style={{ marginBottom: 0 }}>
              Last backup {new Date(settings.lastBackupAt).toLocaleDateString()}.
            </p>
          ) : null}

          <div className="divider" />
          <div className="spread">
            <span>
              Remind me to back up
              <span className="faint" style={{ display: 'block' }}>
                Every {settings.backupReminderDays} days
              </span>
            </span>
            <Toggle
              checked={settings.backupReminderDays > 0}
              onChange={(v) => void updateSettings({ backupReminderDays: v ? 14 : 0 })}
              label="Backup reminder"
            />
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Appearance</h2>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="segmented">
            {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                aria-selected={settings.theme === mode}
                onClick={() => void updateSettings({ theme: mode })}
              >
                {mode === 'system' ? 'Auto' : mode[0].toUpperCase() + mode.slice(1)}
              </button>
            ))}
          </div>
          <div className="divider" />
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="currency">Currency symbol</label>
            <input
              id="currency"
              type="text"
              maxLength={3}
              value={settings.currency}
              onChange={(e) => void updateSettings({ currency: e.target.value })}
              style={{ width: 90 }}
            />
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Organizing</h2>
        </div>
        <div className="card">
          <button className="list-row" onClick={() => setEditing('categories')}>
            <span className="grow">
              <span className="title">Categories</span>
              <span className="faint" style={{ display: 'block' }}>
                {settings.categories.length} — rename, reorder, or add your own
              </span>
            </span>
            <span aria-hidden>›</span>
          </button>
          <button className="list-row" onClick={() => setEditing('occasions')}>
            <span className="grow">
              <span className="title">Occasions</span>
              <span className="faint" style={{ display: 'block' }}>
                {settings.occasions.length} — the tags used for outfits
              </span>
            </span>
            <span aria-hidden>›</span>
          </button>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>This device</h2>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="row wrap">
            <span className="pill-stat">{items.length} pieces</span>
            <span className="pill-stat">{outfits.length} outfits</span>
            <span className="pill-stat">{inspiration.length} inspiration</span>
            {usage ? <span className="pill-stat">{mb(usage.usage)} used</span> : null}
          </div>
          <p className="faint" style={{ marginBottom: 0 }}>
            On iPhone, tap Share → Add to Home Screen to keep this app one tap away. Deleting your
            browser data would remove your wardrobe, so keep a backup.
          </p>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Danger zone</h2>
        </div>
        <button className="btn danger block" onClick={() => setConfirmWipe(true)} disabled={!!busy}>
          Delete everything on this device
        </button>
      </div>

      {editing === 'categories' ? <CategoryEditor onClose={() => setEditing(null)} /> : null}
      {editing === 'occasions' ? <OccasionEditor onClose={() => setEditing(null)} /> : null}

      {busy ? (
        <>
          <div className="scrim" />
          <div className="sheet" style={{ padding: 24 }}>
            <div className="row" style={{ marginBottom: 14 }}>
              <div className="spinner" />
              <strong>{busy}</strong>
            </div>
            <div className="progress">
              <div style={{ width: `${progress}%` }} />
            </div>
          </div>
        </>
      ) : null}

      {pendingRestore ? (
        <Sheet
          title="Restore from backup"
          onClose={() => setPendingRestore(null)}
          footer={
            <>
              <button className="btn" onClick={() => void doRestore('merge')}>
                Add to what's here
              </button>
              <button className="btn primary" onClick={() => void doRestore('replace')}>
                Replace everything
              </button>
            </>
          }
        >
          <p className="muted" style={{ marginTop: 0 }}>
            <strong>{pendingRestore.name}</strong>
          </p>
          <p className="muted">
            <strong>Add to what's here</strong> keeps your current wardrobe and brings in anything
            missing — good for merging two devices.
          </p>
          <p className="muted">
            <strong>Replace everything</strong> wipes what's on this device first — use this when
            restoring onto a new phone.
          </p>
        </Sheet>
      ) : null}

      {summary ? (
        <Sheet
          title="Restored"
          onClose={() => setSummary(null)}
          footer={
            <button className="btn primary" onClick={() => setSummary(null)}>
              Done
            </button>
          }
        >
          <div className="row wrap">
            <span className="pill-stat">{summary.items} pieces</span>
            <span className="pill-stat">{summary.outfits} outfits</span>
            <span className="pill-stat">{summary.inspiration} inspiration</span>
            <span className="pill-stat">{summary.wearLog} logged days</span>
            <span className="pill-stat">{summary.images} photos</span>
          </div>
          {summary.missingImages ? (
            <p className="faint">
              {summary.missingImages} photos were missing from the backup file.
            </p>
          ) : null}
          <p className="faint">
            Backup made {new Date(summary.exportedAt).toLocaleString()}.
          </p>
        </Sheet>
      ) : null}

      {confirmWipe ? (
        <ConfirmSheet
          title="Delete everything?"
          body="Every piece, outfit, inspiration photo and logged day on this device will be erased. If you have a backup file you can restore from it afterwards. This cannot be undone."
          confirmLabel="Delete everything"
          danger
          onConfirm={() => void wipeEverything()}
          onCancel={() => setConfirmWipe(false)}
        />
      ) : null}
    </div>
  )
}
