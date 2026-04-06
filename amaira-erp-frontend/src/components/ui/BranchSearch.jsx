// components/ui/BranchSearch.jsx
// 3-char trigger, 300ms debounce branch search
// Used in: User create/edit, Stock entry (OWNER branch selection)

import { useState, useEffect, useRef } from 'react'
import { userApi } from '../../services/api'

export default function BranchSearch({
  value,          // { id, name } or null
  onChange,       // (branch) => void — { id, name, code, city } or null
  placeholder,
  disabled,
  permission,          // current permission level
  onPermissionChange,  // (perm) => void
}) {
  const [query,       setQuery]       = useState(value?.name || '')
  const [suggestions, setSuggestions] = useState([])
  const [loading,     setLoading]     = useState(false)
  const [open,        setOpen]        = useState(false)
  const timerRef = useRef(null)
  const ref      = useRef()

  useEffect(() => {
    setQuery(value?.name || '')
  }, [value?.name])

  useEffect(() => {
    const h = e => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const handleInput = (val) => {
    setQuery(val)
    if (!val) { onChange(null); setSuggestions([]); setOpen(false); return }

    if (timerRef.current) clearTimeout(timerRef.current)

    if (val.length >= 3) {
      timerRef.current = setTimeout(async () => {
        setLoading(true)
        try {
          const r = await userApi.searchBranches(val)
          setSuggestions(r.data || [])
          setOpen((r.data || []).length > 0)
        } catch { setSuggestions([]) }
        finally { setLoading(false) }
      }, 300)
    } else {
      setSuggestions([])
      setOpen(false)
    }
  }

  const select = (branch) => {
    setQuery(branch.name)
    setSuggestions([])
    setOpen(false)
    onChange(branch)
  }

  const clear = () => {
    setQuery('')
    setSuggestions([])
    setOpen(false)
    onChange(null)
  }

  const PERMISSIONS = [
    { value: 'FULL',       label: 'Full Access',   desc: 'All operations' },
    { value: 'VIEW_ONLY',  label: 'View Only',     desc: 'Read-only' },
    { value: 'STOCK_ONLY', label: 'Stock Only',    desc: 'Stock & inventory' },
    { value: 'CASHIER',    label: 'Cashier',       desc: 'Sales & returns' },
  ]

  return (
    <div ref={ref} className="space-y-2">
      {/* Branch search input */}
      <div className="relative">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">
          store
        </span>
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        )}
        {!loading && value && (
          <button type="button" onClick={clear}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-outline hover:text-error p-1 cursor-pointer">
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        )}
        <input
          className="input-field pl-9 pr-8"
          placeholder={placeholder || "Type branch name (3+ chars)..."}
          value={query}
          disabled={disabled}
          onChange={e => handleInput(e.target.value)}
          onFocus={() => suggestions.length && setOpen(true)}
          autoComplete="off"
        />
        {query.length > 0 && query.length < 3 && (
          <p className="text-outline text-[10px] mt-0.5 pl-1">
            {3 - query.length} more char{3 - query.length !== 1 ? 's' : ''}…
          </p>
        )}
      </div>

      {/* Suggestions dropdown */}
      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 z-50 glass-card shadow-glass overflow-hidden mt-1">
          <div className="max-h-48 overflow-y-auto divide-y divide-outline-variant/8">
            {suggestions.map(b => (
              <button key={b.id} type="button" onClick={() => select(b)}
                className="w-full text-left flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors cursor-pointer">
                <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-primary text-sm">store</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-on-surface text-xs font-semibold">{b.name}</p>
                  <p className="text-outline text-[10px]">{b.city} · {b.code}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Permission selector (only when branch is selected) */}
      {value && onPermissionChange && (
        <div>
          <label className="label">Access Level for this Branch</label>
          <div className="grid grid-cols-2 gap-2">
            {PERMISSIONS.map(p => (
              <button key={p.value} type="button"
                onClick={() => onPermissionChange(p.value)}
                className={`
                  text-left p-2.5 rounded-xl border text-xs transition-all cursor-pointer
                  ${permission === p.value
                    ? 'bg-primary/10 border-primary/30 text-primary'
                    : 'bg-surface-container border-outline-variant/15 text-on-surface-variant hover:border-primary/20'}
                `}>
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
