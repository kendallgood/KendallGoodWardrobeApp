import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Outfit, Season } from '../types'
import { SEASONS } from '../types'
import { uid } from '../lib/db'
import { seasonForDate, todayKey } from '../lib/dates'
import { explainEmpty, suggestOutfits, type SuggestOptions, type Suggestion } from '../lib/suggest'
import { useStore } from '../store'
import { Photo } from '../components/Photo'
import { Chip, Empty, Toggle, useToast } from '../components/ui'
import { OutfitBuilderSheet } from './OutfitBuilder'
import { OutfitDetailSheet } from './OutfitDetail'

function OutfitCard({ outfit, onClick }: { outfit: Outfit; onClick: () => void }) {
  const { items, occasions } = useStore()
  const pieces = outfit.itemIds
    .map((id) => items.find((i) => i.id === id))
    .filter(Boolean)
    .slice(0, 5) as NonNullable<(typeof items)[number]>[]

  return (
    <button className="outfit-card" onClick={onClick} type="button">
      <div
        className="collage"
        style={{ gridTemplateColumns: `repeat(${Math.max(pieces.length, 1)}, 1fr)` }}
      >
        {pieces.map((item) => (
          <span key={item.id} className="cell">
            <Photo id={item.thumbId} alt={item.name} />
          </span>
        ))}
      </div>
      <div className="spread" style={{ marginTop: 10 }}>
        <span style={{ fontWeight: 650 }}>
          {outfit.favorite ? '★ ' : ''}
          {outfit.name}
        </span>
        <span className="faint">
          {outfit.wearCount ? `worn ${outfit.wearCount}×` : 'not worn yet'}
        </span>
      </div>
      <div className="row wrap" style={{ marginTop: 6 }}>
        {outfit.occasions.map((id) => {
          const o = occasions.find((x) => x.id === id)
          return o ? (
            <span key={id} className="pill-stat">
              {o.emoji} {o.name}
            </span>
          ) : null
        })}
      </div>
    </button>
  )
}

function SuggestionCard({
  suggestion,
  onSave,
  onWear,
  onOpenBuilder,
}: {
  suggestion: Suggestion
  onSave: () => void
  onWear: () => void
  onOpenBuilder: () => void
}) {
  const { items } = useStore()
  const pieces = suggestion.itemIds
    .map((id) => items.find((i) => i.id === id))
    .filter(Boolean) as NonNullable<(typeof items)[number]>[]

  return (
    <div className="card" style={{ padding: 12 }}>
      <div
        className="collage"
        style={{ gridTemplateColumns: `repeat(${Math.max(pieces.length, 1)}, 1fr)` }}
      >
        {pieces.map((item) => (
          <span key={item.id} className="cell">
            <Photo id={item.thumbId} alt={item.name} />
          </span>
        ))}
      </div>
      <p className="faint" style={{ margin: '10px 0 4px' }}>
        {pieces.map((p) => p.name).join(' · ')}
      </p>
      {suggestion.reasons.length ? (
        <p className="faint" style={{ marginTop: 0 }}>
          {suggestion.reasons.slice(0, 2).join(' · ')}
        </p>
      ) : null}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn sm" onClick={onOpenBuilder}>
          Tweak
        </button>
        <button className="btn sm" onClick={onSave}>
          Save
        </button>
        <button className="btn sm soft" onClick={onWear}>
          Wear today
        </button>
      </div>
    </div>
  )
}

export function OutfitsScreen() {
  const { items, outfits, occasions, categories, saveOutfit, saveItem, wearLog, setWearLog } =
    useStore()
  const toast = useToast()

  const [tab, setTab] = useState<'saved' | 'suggest'>('saved')
  const [openOutfit, setOpenOutfit] = useState<Outfit | null>(null)
  const [builderOpen, setBuilderOpen] = useState(false)
  const [builderSeed, setBuilderSeed] = useState<string[] | undefined>()
  const [filterOccasion, setFilterOccasion] = useState<string | null>(null)

  const [occasionId, setOccasionId] = useState<string | null>(null)
  const [season, setSeason] = useState<Season | null>(() => seasonForDate(new Date()))
  const [includeOuterwear, setIncludeOuterwear] = useState(true)
  const [includeBag, setIncludeBag] = useState(false)
  const [includeAccessories, setIncludeAccessories] = useState(false)
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [avoidRecent, setAvoidRecent] = useState(true)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [emptyReason, setEmptyReason] = useState<string | null>(null)

  const options = useMemo<SuggestOptions>(
    () => ({
      occasion: occasions.find((o) => o.id === occasionId),
      season: season ?? undefined,
      includeOuterwear,
      includeBag,
      includeAccessories,
      avoidRecentDays: avoidRecent ? 10 : 0,
      favoritesOnly,
    }),
    [
      occasions,
      occasionId,
      season,
      includeOuterwear,
      includeBag,
      includeAccessories,
      avoidRecent,
      favoritesOnly,
    ],
  )

  const runSuggest = useCallback(() => {
    const result = suggestOutfits(items, categories, options, 6)
    setSuggestions(result)
    setEmptyReason(result.length ? null : explainEmpty(items, categories, options))
  }, [items, categories, options])

  useEffect(() => {
    if (tab === 'suggest') runSuggest()
  }, [tab, runSuggest])

  const saveSuggestion = async (s: Suggestion) => {
    const occ = occasions.find((o) => o.id === occasionId)
    const first = items.find((i) => i.id === s.itemIds[0])
    const outfit: Outfit = {
      id: uid('fit-'),
      name: occ ? `${occ.name} look` : first?.name ?? 'Saved look',
      itemIds: s.itemIds,
      occasions: occasionId ? [occasionId] : [],
      seasons: season ? [season] : [],
      favorite: false,
      createdAt: Date.now(),
      wearCount: 0,
    }
    await saveOutfit(outfit)
    toast('Saved to your outfits')
  }

  const wearSuggestion = async (s: Suggestion) => {
    const date = todayKey()
    const existing = wearLog.find((w) => w.date === date)
    await setWearLog({
      date,
      outfitId: existing?.outfitId,
      itemIds: [...new Set([...(existing?.itemIds ?? []), ...s.itemIds])],
      notes: existing?.notes,
    })
    const now = Date.now()
    for (const id of s.itemIds) {
      const item = items.find((i) => i.id === id)
      if (item) await saveItem({ ...item, wearCount: item.wearCount + 1, lastWornAt: now })
    }
    toast('Logged for today')
  }

  const visibleOutfits = filterOccasion
    ? outfits.filter((o) => o.occasions.includes(filterOccasion))
    : outfits

  const liveOpenOutfit = openOutfit ? outfits.find((o) => o.id === openOutfit.id) ?? null : null

  return (
    <div className="screen">
      <div className="segmented" style={{ marginBottom: 16 }}>
        <button aria-selected={tab === 'saved'} onClick={() => setTab('saved')}>
          My outfits
        </button>
        <button aria-selected={tab === 'suggest'} onClick={() => setTab('suggest')}>
          Suggest a look
        </button>
      </div>

      {tab === 'saved' ? (
        outfits.length ? (
          <>
            <div className="chips scroll" style={{ marginBottom: 14 }}>
              <Chip active={!filterOccasion} onClick={() => setFilterOccasion(null)}>
                All · {outfits.length}
              </Chip>
              {occasions
                .filter((o) => outfits.some((f) => f.occasions.includes(o.id)))
                .map((o) => (
                  <Chip
                    key={o.id}
                    active={filterOccasion === o.id}
                    onClick={() => setFilterOccasion(filterOccasion === o.id ? null : o.id)}
                  >
                    <span aria-hidden>{o.emoji}</span>
                    {o.name}
                  </Chip>
                ))}
            </div>
            <div className="stack">
              {visibleOutfits.map((o) => (
                <OutfitCard key={o.id} outfit={o} onClick={() => setOpenOutfit(o)} />
              ))}
            </div>
          </>
        ) : (
          <Empty
            art="✨"
            title="No outfits yet"
            body={
              items.length
                ? 'Build one by hand, or let the app suggest looks from what you own.'
                : 'Add some pieces to your closet first, then build outfits from them.'
            }
            action={
              items.length ? (
                <div className="row" style={{ justifyContent: 'center' }}>
                  <button
                    className="btn"
                    onClick={() => {
                      setBuilderSeed(undefined)
                      setBuilderOpen(true)
                    }}
                  >
                    Build one
                  </button>
                  <button className="btn primary" onClick={() => setTab('suggest')}>
                    Suggest a look
                  </button>
                </div>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <div className="field">
            <span className="field-label">What's the occasion?</span>
            <div className="chips">
              {occasions.map((o) => (
                <Chip
                  key={o.id}
                  active={occasionId === o.id}
                  onClick={() => setOccasionId(occasionId === o.id ? null : o.id)}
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
              <Chip active={!season} onClick={() => setSeason(null)}>
                Any
              </Chip>
              {SEASONS.map((s) => (
                <Chip
                  key={s}
                  tone="sage"
                  active={season === s}
                  onClick={() => setSeason(s)}
                >
                  {s[0].toUpperCase() + s.slice(1)}
                </Chip>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: 6, marginBottom: 16 }}>
            {(
              [
                ['Add a jacket or coat', includeOuterwear, setIncludeOuterwear],
                ['Add a bag', includeBag, setIncludeBag],
                ['Add accessories', includeAccessories, setIncludeAccessories],
                ['Only favorites', favoritesOnly, setFavoritesOnly],
                ['Skip what I wore recently', avoidRecent, setAvoidRecent],
              ] as [string, boolean, (v: boolean) => void][]
            ).map(([label, value, set]) => (
              <div key={label} className="spread" style={{ padding: '8px 10px' }}>
                <span style={{ fontSize: 15 }}>{label}</span>
                <Toggle checked={value} onChange={set} label={label} />
              </div>
            ))}
          </div>

          <button className="btn primary block" onClick={runSuggest} style={{ marginBottom: 16 }}>
            🎲 Shuffle new ideas
          </button>

          {suggestions.length ? (
            <div className="stack">
              {suggestions.map((s, i) => (
                <SuggestionCard
                  key={`${s.itemIds.join('-')}-${i}`}
                  suggestion={s}
                  onSave={() => void saveSuggestion(s)}
                  onWear={() => void wearSuggestion(s)}
                  onOpenBuilder={() => {
                    setBuilderSeed(s.itemIds)
                    setBuilderOpen(true)
                  }}
                />
              ))}
            </div>
          ) : (
            <Empty art="🤔" title="No ideas yet" body={emptyReason ?? 'Tap shuffle to start.'} />
          )}
        </>
      )}

      {liveOpenOutfit ? (
        <OutfitDetailSheet outfit={liveOpenOutfit} onClose={() => setOpenOutfit(null)} />
      ) : null}
      {builderOpen ? (
        <OutfitBuilderSheet
          initialItemIds={builderSeed}
          onClose={() => {
            setBuilderOpen(false)
            setBuilderSeed(undefined)
          }}
        />
      ) : null}
    </div>
  )
}
