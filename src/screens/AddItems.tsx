import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Item } from '../types'
import { extractColors } from '../lib/color'
import { fileToImage, processImage, type ProcessResult } from '../lib/image'
import { putImage, uid } from '../lib/db'
import { useStore } from '../store'
import { ItemFields, suggestName, type ItemDraft } from '../components/ItemFields'
import { Sheet, Toggle, useToast } from '../components/ui'

const DEFAULT_TOLERANCE = 42

interface Props {
  files: File[]
  onClose: () => void
  /** Called after at least one item was saved. */
  onSaved?: () => void
}

/**
 * Bulk-add flow: pick many photos, then tag them one after another.
 * Each photo is processed on arrival, and the background cut-out can be tuned
 * (or turned off) per photo before saving.
 */
export function AddItemsSheet({ files, onClose, onSaved }: Props) {
  const { categories, saveItem } = useStore()
  const toast = useToast()

  const [index, setIndex] = useState(0)
  const [savedCount, setSavedCount] = useState(0)
  const [removeBg, setRemoveBg] = useState(true)
  const [tolerance, setTolerance] = useState(DEFAULT_TOLERANCE)
  const [processing, setProcessing] = useState(true)
  const [result, setResult] = useState<ProcessResult | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<ItemDraft | null>(null)
  // Bumped once the current file has been decoded, which is what actually
  // unblocks the processing effect below.
  const [imageReady, setImageReady] = useState(0)

  const imgRef = useRef<HTMLImageElement | null>(null)
  const previewRef = useRef<string | null>(null)
  const runId = useRef(0)
  const file = files[index]
  const total = files.length

  /** Decode the current file once; the tuner re-processes from this image. */
  useEffect(() => {
    let cancelled = false
    imgRef.current = null
    setError(null)
    setProcessing(true)
    setResult(null)
    fileToImage(file)
      .then((img) => {
        if (cancelled) return
        imgRef.current = img
        setTolerance(DEFAULT_TOLERANCE)
        setRemoveBg(true)
        setImageReady((n) => n + 1)
      })
      .catch((err: Error) => {
        if (cancelled) return
        setError(err.message)
        setProcessing(false)
      })
    return () => {
      cancelled = true
    }
  }, [file])

  const reprocess = useCallback(async () => {
    const img = imgRef.current
    if (!img) return
    const myRun = ++runId.current
    setProcessing(true)
    try {
      const res = await processImage(img, { removeBg, tolerance })
      if (myRun !== runId.current) return
      setResult(res)
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
      previewRef.current = URL.createObjectURL(res.full)
      setPreviewUrl(previewRef.current)
      const colors = extractColors(res.imageData, 3)
      setDraft((prev) => {
        if (prev) return { ...prev, colors }
        const cat = categories[0]
        const base: ItemDraft = {
          name: '',
          categoryId: cat?.id ?? 'tops',
          colors,
          pattern: 'solid',
          formality: 3,
          seasons: [],
          occasions: [],
        }
        return { ...base, name: suggestName(base, cat?.name ?? 'Item') }
      })
    } catch (err) {
      if (myRun === runId.current) setError((err as Error).message)
    } finally {
      if (myRun === runId.current) setProcessing(false)
    }
  }, [removeBg, tolerance, categories])

  // Re-run whenever the photo or the cut-out settings change. The slider is
  // debounced so dragging it doesn't queue a dozen full passes.
  useEffect(() => {
    if (!imageReady || !imgRef.current) return
    const t = setTimeout(() => void reprocess(), 120)
    return () => clearTimeout(t)
  }, [reprocess, imageReady])

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    },
    [],
  )

  const finish = useCallback(() => {
    if (savedCount) onSaved?.()
    onClose()
  }, [savedCount, onSaved, onClose])

  const advance = useCallback(() => {
    if (index + 1 >= total) {
      toast(
        savedCount + 1 === 1 ? '1 piece added to your closet' : `${savedCount + 1} pieces added`,
      )
      if (savedCount + 1 > 0) onSaved?.()
      onClose()
      return
    }
    setDraft(null)
    setIndex((i) => i + 1)
  }, [index, total, savedCount, toast, onSaved, onClose])

  const save = useCallback(async () => {
    if (!draft || !result) return
    const imageId = uid('img-')
    const thumbId = uid('thm-')
    try {
      await putImage(imageId, result.full)
      await putImage(thumbId, result.thumb)
      const item: Item = {
        id: uid('itm-'),
        name: draft.name.trim() || 'Untitled piece',
        categoryId: draft.categoryId,
        colors: draft.colors,
        pattern: draft.pattern,
        formality: draft.formality,
        seasons: draft.seasons,
        occasions: draft.occasions,
        cost: draft.cost,
        brand: draft.brand,
        notes: draft.notes,
        favorite: false,
        archived: false,
        imageId,
        thumbId,
        createdAt: Date.now(),
        wearCount: 0,
      }
      await saveItem(item)
      setSavedCount((n) => n + 1)
      advance()
    } catch (err) {
      toast(`Could not save: ${(err as Error).message}`, { error: true })
    }
  }, [draft, result, saveItem, advance, toast])

  const skip = useCallback(() => {
    if (index + 1 >= total) {
      finish()
      return
    }
    setDraft(null)
    setIndex((i) => i + 1)
  }, [index, total, finish])

  const progress = useMemo(() => ((index + (result ? 1 : 0)) / total) * 100, [index, result, total])

  return (
    <Sheet
      title={total > 1 ? `Add pieces — ${index + 1} of ${total}` : 'Add a piece'}
      onClose={finish}
      footer={
        <>
          <button className="btn" onClick={skip}>
            {index + 1 >= total ? 'Done' : 'Skip'}
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={!draft || !result}>
            {index + 1 >= total ? 'Save' : 'Save & next'}
          </button>
        </>
      }
    >
      {total > 1 ? (
        <div className="progress" style={{ marginBottom: 16 }}>
          <div style={{ width: `${progress}%` }} />
        </div>
      ) : null}

      {error ? (
        <div className="banner warn">
          <span aria-hidden>⚠️</span>
          <span>{error}</span>
        </div>
      ) : null}

      <div
        className="card"
        style={{
          position: 'relative',
          aspectRatio: '4 / 3',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          marginBottom: 14,
          background:
            'repeating-conic-gradient(var(--card-2) 0% 25%, var(--card) 0% 50%) 50% / 18px 18px',
        }}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Preview of the piece you are adding"
            style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 10 }}
          />
        ) : null}
        {processing ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              background: 'color-mix(in srgb, var(--card) 70%, transparent)',
            }}
          >
            <div className="spinner" />
          </div>
        ) : null}
      </div>

      {result?.removalSkipped ? (
        <div className="banner">
          <span aria-hidden>💡</span>
          <span>
            The background was too busy to cut out cleanly, so the photo was kept as-is. Photos on a
            plain wall, bed or floor work best.
          </span>
        </div>
      ) : null}

      <div className="card" style={{ padding: 14, marginBottom: 18 }}>
        <div className="spread">
          <div>
            <div style={{ fontWeight: 600 }}>Remove background</div>
            <div className="faint">Cuts the piece out onto a clean card</div>
          </div>
          <Toggle checked={removeBg} onChange={setRemoveBg} label="Remove background" />
        </div>
        {removeBg ? (
          <div style={{ marginTop: 14 }}>
            <div className="spread" style={{ marginBottom: 4 }}>
              <span className="faint">Less</span>
              <span className="faint">How much to remove</span>
              <span className="faint">More</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={tolerance}
              aria-label="Background removal strength"
              onChange={(e) => setTolerance(Number(e.target.value))}
            />
          </div>
        ) : null}
      </div>

      {draft ? (
        <ItemFields draft={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />
      ) : null}
    </Sheet>
  )
}
