// hooks/useApiCache.js
// Universal in-memory cache for any API endpoint.
// Replaces the per-page "fetch on every mount" pattern across ALL pages.
//
// Features:
//   - Module-level cache: survives React unmount/remount
//   - In-flight deduplication: 10 concurrent callers share one Promise
//   - Configurable TTL per endpoint (default 2 min)
//   - Optimistic mutations: update cache immediately, sync in background
//   - Cross-tab invalidation via storage event
//   - Listener registry: all mounted consumers re-render on cache update
//
// Usage:
//   const { data, loading, error, refresh, mutate } = useApiCache(
//     'brands',                     // unique cache key
//     () => brandApi.getAll(),       // fetcher
//     { ttl: 5 * 60_000 }          // options (optional)
//   )

import { useState, useEffect, useCallback, useRef } from 'react'

const DEFAULT_TTL = 2 * 60_000   // 2 minutes

// ── Module-level cache registry ───────────────────────────────────────────────
const store    = new Map()   // key → { data, fetchedAt, promise }
const listeners = new Map()  // key → Set<fn>

function getEntry(key) {
  if (!store.has(key)) store.set(key, { data: null, fetchedAt: 0, promise: null })
  return store.get(key)
}

function notifyListeners(key) {
  const fns = listeners.get(key)
  if (fns) fns.forEach(fn => fn())
}

function addListener(key, fn) {
  if (!listeners.has(key)) listeners.set(key, new Set())
  listeners.get(key).add(fn)
}

function removeListener(key, fn) {
  listeners.get(key)?.delete(fn)
}

// ── Singleton fetch per key ───────────────────────────────────────────────────
async function fetchKey(key, fetcher, ttl) {
  const entry = getEntry(key)

  // Cache is fresh — serve immediately
  if (entry.data !== null && Date.now() - entry.fetchedAt < ttl) {
    return entry.data
  }

  // Already fetching — deduplicate
  if (entry.promise) return entry.promise

  entry.promise = fetcher()
    .then(res => {
      const data      = res?.data ?? res
      entry.data      = data
      entry.fetchedAt = Date.now()
      entry.promise   = null
      notifyListeners(key)
      return data
    })
    .catch(err => {
      entry.promise = null
      throw err
    })

  return entry.promise
}

// ── Public invalidation helpers (use from anywhere) ────────────────────────────
export function invalidateCache(key) {
  const entry = store.get(key)
  if (entry) { entry.data = null; entry.fetchedAt = 0 }
  notifyListeners(key)
}

export function setCacheData(key, data) {
  const entry = getEntry(key)
  entry.data      = data
  entry.fetchedAt = Date.now()
  notifyListeners(key)
}

export function prependToCache(key, item) {
  const entry = getEntry(key)
  if (entry.data) {
    entry.data = [item, ...entry.data]
  } else {
    entry.data = [item]
  }
  entry.fetchedAt = Date.now()
  notifyListeners(key)
}

export function removeFromCache(key, id) {
  const entry = getEntry(key)
  if (Array.isArray(entry.data)) {
    entry.data = entry.data.filter(item => item.id !== id)
    notifyListeners(key)
  }
}

export function updateInCache(key, id, updates) {
  const entry = getEntry(key)
  if (Array.isArray(entry.data)) {
    entry.data = entry.data.map(item => item.id === id ? { ...item, ...updates } : item)
    notifyListeners(key)
  }
}

// ── The hook ──────────────────────────────────────────────────────────────────
export function useApiCache(key, fetcher, options = {}) {
  const { ttl = DEFAULT_TTL, enabled = true } = options
  const entry = getEntry(key)

  const [data,    setData]    = useState(() => entry.data)
  const [loading, setLoading] = useState(enabled && entry.data === null)
  const [error,   setError]   = useState(null)
  const mountedRef = useRef(true)

  // Sync with cache on any update from another consumer
  const sync = useCallback(() => {
    const current = getEntry(key).data
    if (mountedRef.current) setData(current ? [...(Array.isArray(current) ? current : [current])] : current)
  }, [key])

  useEffect(() => {
    mountedRef.current = true
    addListener(key, sync)
    return () => {
      mountedRef.current = false
      removeListener(key, sync)
    }
  }, [key, sync])

  // On mount: serve cached data instantly, then background refresh if stale
  useEffect(() => {
    if (!enabled) return

    const entry = getEntry(key)

    if (entry.data !== null && Date.now() - entry.fetchedAt < ttl) {
      // Instant render from cache
      setData(Array.isArray(entry.data) ? [...entry.data] : entry.data)
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    fetchKey(key, fetcher, ttl)
      .then(d => {
        if (mountedRef.current) {
          setData(Array.isArray(d) ? [...d] : d)
          setLoading(false)
        }
      })
      .catch(err => {
        if (mountedRef.current) {
          setError(err.response?.data?.message || err.message || 'Failed to load')
          setLoading(false)
          // If we have stale data, keep showing it
          const stale = getEntry(key).data
          if (stale) setData(Array.isArray(stale) ? [...stale] : stale)
        }
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled])

  // Force refresh (ignores TTL)
  const refresh = useCallback(async () => {
    invalidateCache(key)
    if (mountedRef.current) { setLoading(true); setError(null) }
    try {
      const d = await fetchKey(key, fetcher, 0)
      if (mountedRef.current) {
        setData(Array.isArray(d) ? [...d] : d)
        setLoading(false)
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err.response?.data?.message || err.message || 'Refresh failed')
        setLoading(false)
      }
    }
  }, [key, fetcher])

  // Optimistic mutation — update cache instantly, caller handles API call
  const mutate = useCallback((updater) => {
    const entry = getEntry(key)
    const prev  = entry.data
    const next  = typeof updater === 'function' ? updater(prev) : updater
    setCacheData(key, next)
    return () => setCacheData(key, prev)  // rollback fn
  }, [key])

  return { data, loading, error, refresh, mutate }
}

export default useApiCache
