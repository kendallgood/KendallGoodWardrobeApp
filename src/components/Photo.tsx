import { useEffect, useState } from 'react'
import { getImage } from '../lib/db'

/**
 * Object URLs are cached so scrolling the closet doesn't re-read IndexedDB, and
 * evicted oldest-first so a very large wardrobe can't grow the cache forever.
 */
const cache = new Map<string, string>()
const MAX_CACHED = 400

function evictIfNeeded() {
  while (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value as string | undefined
    if (!oldest) break
    const url = cache.get(oldest)!
    cache.delete(oldest)
    URL.revokeObjectURL(url)
  }
}

export function forgetImage(id: string) {
  const url = cache.get(id)
  if (url) {
    cache.delete(id)
    URL.revokeObjectURL(url)
  }
}

export function useImageUrl(id: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => (id ? cache.get(id) ?? null : null))

  useEffect(() => {
    if (!id) {
      setUrl(null)
      return
    }
    const cached = cache.get(id)
    if (cached) {
      setUrl(cached)
      return
    }
    let cancelled = false
    getImage(id)
      .then((blob) => {
        if (cancelled || !blob) return
        const objectUrl = URL.createObjectURL(blob)
        cache.set(id, objectUrl)
        evictIfNeeded()
        setUrl(objectUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [id])

  return url
}

interface PhotoProps {
  id?: string
  alt: string
  className?: string
  fallback?: string
}

export function Photo({ id, alt, className, fallback = '👗' }: PhotoProps) {
  const url = useImageUrl(id)
  if (!url)
    return (
      <span className={className} aria-label={alt} style={{ fontSize: 26, opacity: 0.35 }}>
        {fallback}
      </span>
    )
  return <img className={className} src={url} alt={alt} loading="lazy" decoding="async" />
}
