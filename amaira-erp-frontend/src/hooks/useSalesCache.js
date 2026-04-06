// hooks/useSalesCache.js
// Lightweight in-memory cache for sales list data.
// Eliminates re-fetching when navigating Sales → New Sale → Back to Sales.
//
// Usage:
//   const { sales, loading, error, refresh, addSale } = useSalesCache()
//
// - Data survives React component unmount/remount (module-level cache)
// - TTL: 2 minutes. Stale data is refreshed on background without blocking UI
// - addSale(newSale): optimistic prepend — instant UI update after create
// - refresh(): force-refetch (manual refresh button)

import { useState, useEffect, useCallback, useRef } from 'react'
import { saleApi } from '../services/api'

// ── Module-level cache (persists across component mounts) ──────────────────
const CACHE_TTL_MS = 2 * 60 * 1000  // 2 minutes

const cache = {
  data:      null,       // Sale[]
  fetchedAt: 0,          // timestamp
  promise:   null,       // in-flight fetch promise (deduplication)
}

function isFresh() {
  return cache.data !== null && Date.now() - cache.fetchedAt < CACHE_TTL_MS
}

// ── Singleton fetch — multiple callers share one in-flight request ──────────
async function fetchSales() {
  if (cache.promise) return cache.promise   // deduplicate concurrent calls

  cache.promise = saleApi.getAll()
    .then(r => {
      cache.data      = r.data || []
      cache.fetchedAt = Date.now()
      cache.promise   = null
      return cache.data
    })
    .catch(err => {
      cache.promise = null
      throw err
    })

  return cache.promise
}

// ── Listener registry — notify all mounted consumers on update ─────────────
const listeners = new Set()

function notify() {
  listeners.forEach(fn => fn())
}

// ── The hook ──────────────────────────────────────────────────────────────
export function useSalesCache() {
  const [sales,   setSales]   = useState(() => cache.data || [])
  const [loading, setLoading] = useState(!isFresh())
  const [error,   setError]   = useState(null)

  // Re-render this component when cache updates
  const update = useCallback(() => {
    setSales([...(cache.data || [])])
  }, [])

  useEffect(() => {
    listeners.add(update)
    return () => listeners.delete(update)
  }, [update])

  // On mount: serve cached data immediately, refresh in background if stale
  useEffect(() => {
    if (isFresh()) {
      // Instant render from cache, no loading state
      setSales([...cache.data])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    fetchSales()
      .then(data => {
        setSales([...data])
        notify()
      })
      .catch(err => {
        setError(err.response?.data?.message || 'Failed to load sales')
      })
      .finally(() => setLoading(false))
  }, [])

  // Manual force-refresh (ignores TTL)
  const refresh = useCallback(async () => {
    cache.data      = null
    cache.fetchedAt = 0
    setLoading(true)
    setError(null)
    try {
      const data = await fetchSales()
      setSales([...data])
      notify()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to refresh')
    } finally {
      setLoading(false)
    }
  }, [])

  // Optimistic prepend — call after successful saleApi.create()
  // Adds new sale to top of list instantly, no API round-trip needed
  const addSale = useCallback((newSale) => {
    if (!cache.data) cache.data = []
    cache.data = [newSale, ...cache.data]
    cache.fetchedAt = Date.now()  // reset TTL
    notify()  // update all mounted SalesPage instances
  }, [])

  // Invalidate cache (force next mount to refetch)
  const invalidate = useCallback(() => {
    cache.data      = null
    cache.fetchedAt = 0
  }, [])

  return { sales, loading, error, refresh, addSale, invalidate }
}

export default useSalesCache
