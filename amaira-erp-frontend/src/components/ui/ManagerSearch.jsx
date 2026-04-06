// ✅ FIXED: ManagerSearch.jsx (standalone reusable component)
// Root causes of suggestion not clearing:
//   1. NO ESC key handler — typing ESC did nothing
//   2. useEffect for outside click only used 'mousedown', missed touch events
//   3. Results stayed visible after input blur (tabbing away)
//   4. No debounce — rapid typing caused stale results
//
// Fix: useEscapeKey + useOutsideClick hooks + 200ms debounce + blur handler

import { useState, useEffect, useRef, useCallback } from 'react'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useOutsideClick } from '../../hooks/useOutsideClick'

export default function ManagerSearch({
  value,          // userId string | null
  onChange,       // (userId | null) => void
  allUsers,       // User[]
  currentUserId,  // to exclude self from results
  placeholder,
  disabled,
}) {
  const [query,   setQuery]   = useState('')
  const [open,    setOpen]    = useState(false)
  const [results, setResults] = useState([])
  const debounceRef = useRef(null)

  // ── Sync display value when controlled value changes ──────
  useEffect(() => {
    if (value) {
      const u = allUsers.find(u => u.id === value)
      if (u) setQuery(`${u.firstName} ${u.lastName || ''}`.trim())
    } else {
      setQuery('')
    }
  }, [value, allUsers])

  // ── Search with 200ms debounce ────────────────────────────
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (query.length >= 3) {
      debounceRef.current = setTimeout(() => {
        const q     = query.toLowerCase()
        const found = (allUsers || []).filter(u =>
          u.id !== currentUserId &&
          (
            u.firstName?.toLowerCase().includes(q) ||
            u.lastName?.toLowerCase().includes(q)  ||
            u.email?.toLowerCase().includes(q)      ||
            u.employeeId?.toLowerCase().includes(q)
          )
        ).slice(0, 8)
        setResults(found)
        setOpen(found.length > 0)
      }, 200)
    } else {
      setResults([])
      setOpen(false)
    }

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, allUsers, currentUserId])

  // ── ESC closes suggestion list ────────────────────────────
  // ✅ FIX: was missing entirely
  useEscapeKey(useCallback(() => {
    if (open) setOpen(false)
  }, [open]), open)

  // ── Outside click / touch closes suggestion list ──────────
  const containerRef = useOutsideClick(useCallback(() => setOpen(false), []))

  const select = (u) => {
    onChange(u.id)
    setQuery(`${u.firstName} ${u.lastName || ''}`.trim())
    setOpen(false)
    setResults([])
  }

  const clear = () => {
    onChange(null)
    setQuery('')
    setResults([])
    setOpen(false)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
    if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">
          manage_accounts
        </span>
        <input
          className="input-field pl-9 pr-8"
          placeholder={placeholder || "Type 3+ chars to search manager..."}
          value={query}
          disabled={disabled}
          autoComplete="off"
          onChange={e => {
            const v = e.target.value
            setQuery(v)
            if (!v) clear()
          }}
          onFocus={() => results.length > 0 && setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {/* Clear button — only when a value is selected */}
        {value && (
          <button
            type="button"
            onClick={clear}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-outline hover:text-error p-1 cursor-pointer transition-colors"
            title="Clear"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        )}
      </div>

      {/* Character count hint */}
      {query.length > 0 && query.length < 3 && (
        <p className="text-outline text-[10px] mt-0.5 pl-1">
          {3 - query.length} more char{3 - query.length !== 1 ? 's' : ''} to search…
        </p>
      )}

      {/* Suggestions dropdown */}
      {open && results.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 glass-card shadow-glass overflow-hidden animate-slide-up">
          {/* ESC hint */}
          <div className="px-3 py-1.5 border-b border-outline-variant/10 flex items-center justify-between">
            <p className="text-outline text-[10px]">{results.length} result{results.length !== 1 ? 's' : ''}</p>
            <p className="text-outline text-[10px]">ESC to close</p>
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-outline-variant/8">
            {results.map(u => (
              <button
                key={u.id}
                type="button"
                onClick={() => select(u)}
                className="w-full text-left flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors cursor-pointer"
              >
                <div className="w-7 h-7 rounded-full bg-primary/15 border border-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-primary text-[10px] font-bold">
                    {(u.firstName?.[0] || '') + (u.lastName?.[0] || '')}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-on-surface text-xs font-semibold">{u.firstName} {u.lastName}</p>
                  <p className="text-outline text-[10px]">{u.email} · {u.employeeId}</p>
                </div>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-surface-container text-outline border border-outline-variant/15">
                  {u.role}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
