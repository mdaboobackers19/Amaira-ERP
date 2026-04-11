// components/ui/ManagerSearch.jsx
//
// BUGS FIXED vs original:
//   BUG-1  Dropdown rendered as `absolute` child of a `relative` wrapper.
//          When ManagerSearch is placed inside a modal (z-[200]) the dropdown
//          sits at z-50, making it render BEHIND the modal backdrop.
//          FIX: Switch to DropdownPortal — renders into document.body at z-[400],
//          above every modal and drawer in the app.
//
//   BUG-2  The outer container div (`class="relative"`) has no overflow concern
//          for the portal, but the old absolute dropdown WAS clipped by the modal
//          panel's `overflow:hidden` or `max-h-[90vh] overflow-hidden`.
//          FIX: Portal escapes all ancestor overflow constraints.
//
//   BUG-3  keyboard navigation was missing (ArrowUp/Down/Enter).
//          FIX: SuggestionList component from DropdownPortal handles keyboard nav.
//
// Preserved from previous fix:
//   ✓ useEscapeKey hook
//   ✓ useOutsideClick hook (now inside DropdownPortal)
//   ✓ 200 ms debounce
//   ✓ 3-char minimum
//   ✓ clear button
//   ✓ touch event support (inside DropdownPortal)

import { useState, useEffect, useRef, useCallback } from 'react'
import { useDropdownPortal, SuggestionList } from './DropdownPortal'

export default function ManagerSearch({
  value,           // userId string | null
  onChange,        // (userId | null) => void
  allUsers,        // User[]
  currentUserId,   // exclude self from results
  placeholder,
  disabled,
}) {
  const [query,   setQuery]   = useState('')
  const [results, setResults] = useState([])
  const debounceRef = useRef(null)

  const {
    triggerRef,
    DropdownPortal,
    isOpen,
    open: openDrop,
    close: closeDrop,
  } = useDropdownPortal('bottom')

  // ── Sync display value when controlled value changes ────────
  useEffect(() => {
    if (value && Array.isArray(allUsers)) {
      const u = allUsers.find(u => u.id === value)
      if (u) setQuery(`${u.firstName} ${u.lastName || ''}`.trim())
    } else if (!value) {
      setQuery('')
    }
  }, [value, allUsers])

  // ── Debounced search (200 ms) ───────────────────────────────
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (query.length >= 3) {
      debounceRef.current = setTimeout(() => {
        const q     = query.toLowerCase()
        const found = (allUsers || [])
          .filter(u =>
            u.id !== currentUserId && (
              u.firstName?.toLowerCase().includes(q) ||
              u.lastName?.toLowerCase().includes(q)  ||
              u.email?.toLowerCase().includes(q)     ||
              u.employeeId?.toLowerCase().includes(q)
            )
          )
          .slice(0, 8)
        setResults(found)
        if (found.length > 0) openDrop()
        else closeDrop()
      }, 200)
    } else {
      setResults([])
      closeDrop()
    }

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query, allUsers, currentUserId, openDrop, closeDrop])

  // ── Handlers ────────────────────────────────────────────────
  const select = useCallback((u) => {
    onChange(u.id)
    setQuery(`${u.firstName} ${u.lastName || ''}`.trim())
    closeDrop()
    setResults([])
  }, [onChange, closeDrop])

  const clear = useCallback(() => {
    onChange(null)
    setQuery('')
    setResults([])
    closeDrop()
  }, [onChange, closeDrop])

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeDrop() }
    if (e.key === 'Tab')    { closeDrop() }
  }

  // ── Render ──────────────────────────────────────────────────
  return (
    <div ref={triggerRef}>
      {/* Input */}
      <div className="relative">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">
          manage_accounts
        </span>
        <input
          className="input-field pl-9 pr-8"
          placeholder={placeholder || 'Type 3+ chars to search manager…'}
          value={query}
          disabled={disabled}
          autoComplete="off"
          onChange={e => {
            const v = e.target.value
            setQuery(v)
            if (!v) clear()
          }}
          onFocus={() => results.length > 0 && openDrop()}
          onKeyDown={handleKeyDown}
        />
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

      {/* Char count hint */}
      {query.length > 0 && query.length < 3 && (
        <p className="text-outline text-[10px] mt-0.5 pl-1">
          {3 - query.length} more char{3 - query.length !== 1 ? 's' : ''} to search…
        </p>
      )}

      {/* Portal dropdown — renders into document.body at z-[400] */}
      <DropdownPortal>
        <SuggestionList
          items={results}
          onSelect={select}
          keyExtractor={u => u.id}
          maxHeight="13rem"
          emptyLabel="No matching users"
          header={
            <div className="flex items-center justify-between">
              <p className="text-outline text-[10px]">
                {results.length} result{results.length !== 1 ? 's' : ''}
              </p>
              <p className="text-outline text-[10px]">↑↓ navigate · Enter select · ESC close</p>
            </div>
          }
          renderItem={(u, focused) => (
            <div className={`flex items-center gap-3 px-3 py-2.5 ${focused ? 'bg-white/8' : ''}`}>
              <div className="w-7 h-7 rounded-full bg-primary/15 border border-primary/20 flex items-center justify-center flex-shrink-0">
                <span className="text-primary text-[10px] font-bold">
                  {(u.firstName?.[0] || '') + (u.lastName?.[0] || '')}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-on-surface text-xs font-semibold">
                  {u.firstName} {u.lastName}
                </p>
                <p className="text-outline text-[10px]">{u.email} · {u.employeeId}</p>
              </div>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-surface-container text-outline border border-outline-variant/15">
                {u.role}
              </span>
            </div>
          )}
        />
      </DropdownPortal>
    </div>
  )
}
