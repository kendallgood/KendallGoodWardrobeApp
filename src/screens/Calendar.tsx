import { useMemo, useState } from 'react'
import type { Item, WearLog } from '../types'
import {
  WEEKDAY_INITIALS,
  dateKey,
  formatLong,
  monthLabel,
  monthMatrix,
  parseKey,
  todayKey,
} from '../lib/dates'
import { useStore } from '../store'
import { Photo } from '../components/Photo'
import { Chip, Empty, Sheet, useToast } from '../components/ui'
import { ItemTile } from './Closet'

function DayEditor({ date, onClose }: { date: string; onClose: () => void }) {
  const { items, outfits, categories, wearLog, setWearLog, clearWearLog, saveItem, saveOutfit } =
    useStore()
  const toast = useToast()
  const existing = wearLog.find((w) => w.date === date)

  const [outfitId, setOutfitId] = useState<string | undefined>(existing?.outfitId)
  const [itemIds, setItemIds] = useState<string[]>(existing?.itemIds ?? [])
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [pickerCategory, setPickerCategory] = useState(categories[0]?.id ?? '')

  const pool = items.filter((i) => !i.archived && i.categoryId === pickerCategory)

  const chooseOutfit = (id: string) => {
    if (outfitId === id) {
      setOutfitId(undefined)
      return
    }
    const outfit = outfits.find((o) => o.id === id)
    setOutfitId(id)
    if (outfit) setItemIds((prev) => [...new Set([...prev, ...outfit.itemIds])])
  }

  const save = async () => {
    if (!itemIds.length && !outfitId) {
      await clearWearLog(date)
      toast('Day cleared')
      onClose()
      return
    }
    const wasLogged = !!existing
    await setWearLog({ date, outfitId, itemIds, notes: notes.trim() || undefined })

    // Wear counts only move on the first log for a day, so editing a note or
    // swapping a piece cannot inflate the totals.
    if (!wasLogged) {
      const now = parseKey(date).getTime()
      for (const id of itemIds) {
        const item = items.find((i) => i.id === id)
        if (item)
          await saveItem({
            ...item,
            wearCount: item.wearCount + 1,
            lastWornAt: Math.max(item.lastWornAt ?? 0, now),
          })
      }
      if (outfitId) {
        const outfit = outfits.find((o) => o.id === outfitId)
        if (outfit)
          await saveOutfit({
            ...outfit,
            wearCount: outfit.wearCount + 1,
            lastWornAt: Math.max(outfit.lastWornAt ?? 0, now),
          })
      }
    }
    toast('Saved')
    onClose()
  }

  const removeDay = async () => {
    await clearWearLog(date)
    toast('Day cleared')
    onClose()
  }

  return (
    <Sheet
      title={formatLong(date)}
      onClose={onClose}
      footer={
        <>
          {existing ? (
            <button className="btn danger" onClick={() => void removeDay()}>
              Clear day
            </button>
          ) : (
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
          )}
          <button className="btn primary" onClick={() => void save()}>
            Save
          </button>
        </>
      }
    >
      {outfits.length ? (
        <div className="field">
          <span className="field-label">Wore a saved outfit</span>
          <div className="chips">
            {outfits.map((o) => (
              <Chip key={o.id} active={outfitId === o.id} onClick={() => chooseOutfit(o.id)}>
                {o.name}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}

      <div className="field">
        <span className="field-label">
          Pieces worn {itemIds.length ? `· ${itemIds.length}` : ''}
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
                showLabel={false}
                selected={itemIds.includes(item.id)}
                onClick={() =>
                  setItemIds((prev) =>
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

      <div className="field">
        <label htmlFor="day-notes">Notes</label>
        <textarea
          id="day-notes"
          value={notes}
          placeholder="Parent conferences — got compliments on the blazer."
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Sheet>
  )
}

function Insights() {
  const { items, outfits, wearLog, settings, categories } = useStore()

  const stats = useMemo(() => {
    const active = items.filter((i) => !i.archived)
    const totalCost = active.reduce((n, i) => n + (i.cost ?? 0), 0)
    const withCost = active.filter((i) => i.cost != null)
    const neverWorn = active.filter((i) => !i.wearCount)
    const mostWorn = [...active].sort((a, b) => b.wearCount - a.wearCount).slice(0, 5)
    const bestValue = withCost
      .filter((i) => i.wearCount > 0)
      .map((i) => ({ item: i, cpw: i.cost! / i.wearCount }))
      .sort((a, b) => a.cpw - b.cpw)
      .slice(0, 5)
    const worstValue = withCost
      .filter((i) => i.wearCount > 0)
      .map((i) => ({ item: i, cpw: i.cost! / i.wearCount }))
      .sort((a, b) => b.cpw - a.cpw)
      .slice(0, 3)

    const byCategory = categories.map((c) => ({
      category: c,
      count: active.filter((i) => i.categoryId === c.id).length,
    }))

    const now = new Date()
    const thisMonth = wearLog.filter((w) => w.date.startsWith(dateKey(now).slice(0, 7)))

    return {
      active,
      totalCost,
      neverWorn,
      mostWorn,
      bestValue,
      worstValue,
      byCategory,
      daysLogged: wearLog.length,
      thisMonth: thisMonth.length,
    }
  }, [items, wearLog, categories])

  if (!items.length)
    return (
      <Empty
        art="📊"
        title="Nothing to measure yet"
        body="Add pieces and log what you wear, and this page will show what earns its place in your closet."
      />
    )

  const row = (label: string, value: string) => (
    <div
      key={label}
      className="spread"
      style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}
    >
      <span className="muted">{label}</span>
      <strong>{value}</strong>
    </div>
  )

  return (
    <>
      <div className="card" style={{ padding: '4px 16px 12px', marginBottom: 18 }}>
        {row('Pieces in rotation', String(stats.active.length))}
        {row('Saved outfits', String(outfits.length))}
        {row('Days logged', String(stats.daysLogged))}
        {row('Logged this month', String(stats.thisMonth))}
        {stats.totalCost > 0
          ? row('Closet value entered', `${settings.currency}${stats.totalCost.toFixed(0)}`)
          : null}
      </div>

      {stats.mostWorn.some((i) => i.wearCount > 0) ? (
        <div className="section">
          <div className="section-title">
            <h2>Most worn</h2>
          </div>
          <div className="grid">
            {stats.mostWorn
              .filter((i) => i.wearCount > 0)
              .map((item) => (
                <ItemTile key={item.id} item={item} />
              ))}
          </div>
        </div>
      ) : null}

      {stats.bestValue.length ? (
        <div className="section">
          <div className="section-title">
            <h2>Best value</h2>
            <span className="count">cost ÷ wears</span>
          </div>
          <div className="card" style={{ padding: '4px 16px 12px' }}>
            {stats.bestValue.map(({ item, cpw }) =>
              row(item.name, `${settings.currency}${cpw.toFixed(2)} per wear`),
            )}
          </div>
        </div>
      ) : null}

      {stats.worstValue.length ? (
        <div className="section">
          <div className="section-title">
            <h2>Costliest per wear</h2>
          </div>
          <div className="card" style={{ padding: '4px 16px 12px' }}>
            {stats.worstValue.map(({ item, cpw }) =>
              row(item.name, `${settings.currency}${cpw.toFixed(2)} per wear`),
            )}
          </div>
        </div>
      ) : null}

      {stats.neverWorn.length ? (
        <div className="section">
          <div className="section-title">
            <h2>Never worn</h2>
            <span className="count">{stats.neverWorn.length} pieces</span>
          </div>
          <p className="faint" style={{ marginTop: -4 }}>
            These have not been logged yet. Worth a wear — or a donation pile.
          </p>
          <div className="grid">
            {stats.neverWorn.slice(0, 12).map((item) => (
              <ItemTile key={item.id} item={item} />
            ))}
          </div>
        </div>
      ) : null}

      <div className="section">
        <div className="section-title">
          <h2>What you own</h2>
        </div>
        <div className="card" style={{ padding: '4px 16px 12px' }}>
          {stats.byCategory
            .filter((c) => c.count)
            .map((c) => row(`${c.category.emoji} ${c.category.name}`, String(c.count)))}
        </div>
      </div>
    </>
  )
}

function dayThumbId(log: WearLog | undefined, items: Item[]): string | undefined {
  if (!log) return undefined
  for (const id of log.itemIds) {
    const item = items.find((i) => i.id === id)
    if (item) return item.thumbId
  }
  return undefined
}

export function CalendarScreen() {
  const { wearLog, items } = useStore()
  const [tab, setTab] = useState<'calendar' | 'insights'>('calendar')
  const [cursor, setCursor] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [openDate, setOpenDate] = useState<string | null>(null)

  const days = useMemo(() => monthMatrix(cursor.year, cursor.month), [cursor])
  const logByDate = useMemo(() => new Map(wearLog.map((w) => [w.date, w])), [wearLog])
  const today = todayKey()

  const shift = (delta: number) =>
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })

  return (
    <div className="screen">
      <div className="segmented" style={{ marginBottom: 16 }}>
        <button aria-selected={tab === 'calendar'} onClick={() => setTab('calendar')}>
          Calendar
        </button>
        <button aria-selected={tab === 'insights'} onClick={() => setTab('insights')}>
          Insights
        </button>
      </div>

      {tab === 'calendar' ? (
        <>
          <div className="spread" style={{ marginBottom: 12 }}>
            <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
              ‹
            </button>
            <strong style={{ fontSize: 17 }}>{monthLabel(cursor.year, cursor.month)}</strong>
            <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month">
              ›
            </button>
          </div>

          <div className="cal-grid" style={{ marginBottom: 6 }}>
            {WEEKDAY_INITIALS.map((d, i) => (
              <div key={i} className="cal-head">
                {d}
              </div>
            ))}
          </div>

          <div className="cal-grid">
            {days.map((d) => {
              const key = dateKey(d)
              const log = logByDate.get(key)
              const thumbId = dayThumbId(log, items)
              const otherMonth = d.getMonth() !== cursor.month
              return (
                <button
                  key={key}
                  className={`cal-day${otherMonth ? ' other' : ''}${key === today ? ' today' : ''}${
                    log ? ' has-log' : ''
                  }`}
                  onClick={() => setOpenDate(key)}
                  aria-label={`${formatLong(key)}${log ? ' — outfit logged' : ''}`}
                >
                  {thumbId ? <Photo id={thumbId} alt="" className="thumb" /> : null}
                  <span className="num">{d.getDate()}</span>
                </button>
              )
            })}
          </div>

          <p className="faint" style={{ marginTop: 14, textAlign: 'center' }}>
            Tap any day to log what you wore.
          </p>

          {wearLog.length ? (
            <div className="section">
              <div className="section-title">
                <h2>Recently worn</h2>
              </div>
              <div className="card">
                {[...wearLog]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 6)
                  .map((log) => (
                    <button key={log.date} className="list-row" onClick={() => setOpenDate(log.date)}>
                      <span className="grow">
                        <span className="title">{formatLong(log.date)}</span>
                        <span className="faint" style={{ display: 'block' }}>
                          {log.itemIds.length} {log.itemIds.length === 1 ? 'piece' : 'pieces'}
                          {log.notes ? ` · ${log.notes}` : ''}
                        </span>
                      </span>
                      <span aria-hidden>›</span>
                    </button>
                  ))}
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <Insights />
      )}

      {openDate ? <DayEditor date={openDate} onClose={() => setOpenDate(null)} /> : null}
    </div>
  )
}
