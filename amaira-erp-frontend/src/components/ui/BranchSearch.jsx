// components/ui/BranchSearch.jsx
//
// BUGS FIXED vs original:
//   BUG-1  Dropdown `div` was inside `<div ref={ref} className="space-y-2">` which
//          uses `space-y-2` (flex-direction: column gap) but the dropdown had
//          `absolute` positioning. The parent has no `position:relative` set, so the
//          dropdown positioned itself relative to the nearest positioned ancestor —
//          which could be the modal panel or the page root, leading to misalignment.
//          Additionally `space-y-2` does NOT clip overflow so the dropdown was
//          partially misaligned vs the input.
//          FIX: Use DropdownPortal — positions with `fixed` from getBoundingClientRect.
//
//   BUG-2  ESC key had no handler — pressing ESC while typing did nothing.
//          FIX: DropdownPortal's useEscapeKey handles it automatically.
//
//   BUG-3  Touch events not handled — `document.addEventListener('mousedown', h)`
//          missed touch-based outside closes on mobile.
//          FIX: DropdownPortal's useOutsideClick covers both mousedown + touchstart.
//
//   BUG-4  `overflow:hidden` on the outer glass-card clipped the dropdown.
//          FIX: Portal renders outside all ancestor overflow contexts.

import { useState, useEffect, useRef, useCallback } from 'react'
import { userApi } from '../../services/api'
import { useDropdownPortal, SuggestionList } from './DropdownPortal'

export default function BranchSearch({
  value,               // { id, name } | null
  onChange,            // (branch) => void — { id, name, code, city } | null
  placeholder,
  disabled,
  permission,          // current permission level
  onPermissionChange,  // (perm) => void
}) {
  const [query,       setQuery]       = useState(value?.name || '')
  const [suggestions, setSuggestions] = useState([])
  const [loading,     setLoading]     = useState(false)
  const timerRef = useRef(null)

  const {
    triggerRef,
    DropdownPortal,
    isOpen,
    open: openDrop,
    close: closeDrop,
  } = useDropdownPortal('bottom')

  // Sync display value when controlled value changes
  useEffect(() => {
    setQuery(value?.name || '')
  }, [value?.name])

  // ── Input handler with 300 ms debounce ────────────────────
  const handleInput = useCallback((val) => {
    setQuery(val)

    if (!val) {
      onChange(null)
      setSuggestions([])
      closeDrop()
      return
    }

    if (timerRef.current) clearTimeout(timerRef.current)

    if (val.length >= 3) {
      timerRef.current = setTimeout(async () => {
        setLoading(true)
        try {
          const r = await userApi.searchBranches(val)
          const list = r.data || []
          setSuggestions(list)
          if (list.length > 0) openDrop()
          else closeDrop()
        } catch {
          setSuggestions([])
          closeDrop()
        } finally {
          setLoading(false)
        }
      }, 300)
    } else {
      setSuggestions([])
      closeDrop()
    }
  }, [onChange, openDrop, closeDrop])

  // ── Select / clear ─────────────────────────────────────────
  const select = useCallback((branch) => {
    setQuery(branch.name)
    setSuggestions([])
    closeDrop()
    onChange(branch)
  }, [onChange, closeDrop])

  const clear = useCallback(() => {
    setQuery('')
    setSuggestions([])
    closeDrop()
    onChange(null)
  }, [onChange, closeDrop])

  // ── Permission options ─────────────────────────────────────
  const PERMISSIONS = [
    { value: 'FULL',       label: 'Full Access',  desc: 'All operations' },
    { value: 'VIEW_ONLY',  label: 'View Only',    desc: 'Read-only' },
    { value: 'STOCK_ONLY', label: 'Stock Only',   desc: 'Stock & inventory' },
    { value: 'CASHIER',    label: 'Cashier',      desc: 'Sales & returns' },
  ]

  // ── Render ──────────────────────────────────────────────────
  return (
    <div className="space-y-2">
      {/* Input — triggerRef wraps just the input row */}
      <div ref={triggerRef} className="relative">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">
          store
        </span>
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        )}
        {!loading && value && (
          <button
            type="button"
            onClick={clear}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-outline hover:text-error p-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        )}
        <input
          className="input-field pl-9 pr-8"
          placeholder={placeholder || 'Type branch name (3+ chars)…'}
          value={query}
          disabled={disabled}
          onChange={e => handleInput(e.target.value)}
          onFocus={() => suggestions.length > 0 && openDrop()}
          autoComplete="off"
        />

        {query.length > 0 && query.length < 3 && (
          <p className="text-outline text-[10px] mt-0.5 pl-1">
            {3 - query.length} more char{3 - query.length !== 1 ? 's' : ''}…
          </p>
        )}

        {/* Portal dropdown — renders into document.body at z-[400] */}
        <DropdownPortal>
          <SuggestionList
            items={suggestions}
            onSelect={select}
            keyExtractor={b => b.id}
            maxHeight="12rem"
            emptyLabel="No matching branches"
            renderItem={(b, focused) => (
              <div className={`flex items-center gap-3 px-3 py-2.5 ${focused ? 'bg-white/8' : ''}`}>
                <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-primary text-sm">store</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-on-surface text-xs font-semibold">{b.name}</p>
                  <p className="text-outline text-[10px]">{b.city} · {b.code}</p>
                </div>
              </div>
            )}
          />
        </DropdownPortal>
      </div>

      {/* Permission selector (only when branch is selected) */}
      {value && onPermissionChange && (
        <div>
          <label className="label">Access Level for this Branch</label>
          <div className="grid grid-cols-2 gap-2">
            {PERMISSIONS.map(p => (
              <button
                key={p.value}
                type="button"
                onClick={() => onPermissionChange(p.value)}
                className={`
                  text-left p-2.5 rounded-xl border text-xs transition-all cursor-pointer
                  ${permission === p.value
                    ? 'bg-primary/10 border-primary/30 text-primary'
                    : 'bg-surface-container border-outline-variant/15 text-on-surface-variant hover:border-primary/20'}
                `}
              >
                <p className="font-semibold">{p.label}</p>
                <p className="text-[10px] opacity-70 mt-0.5">{p.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
