import { useEffect, useState, useCallback } from 'react'
import { profileOptionApi, userApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'

/* ══════════════════════════════════════════════════════════
   Oracle-Style Application Profile Configuration
   Priority: USER → SITE → DEFAULT
   Columns: Code | Label | Type | Default | Site Value | User Value | Effective
══════════════════════════════════════════════════════════ */

const CATEGORY_MAP = {
  'Stock & Inventory': ['ALLOW_NEGATIVE_STOCK', 'AUTO_APPROVE_STOCK', 'LOW_STOCK_THRESHOLD'],
  'Sales & Billing':   ['BILL_ROUNDING', 'REQUIRE_CUSTOMER_MOBILE', 'SHOW_COST_PRICE', 'AUTO_PRINT_ON_SALE'],
  'GST & Tax':         ['GST_DEFAULT_RATE'],
  'System & Security': ['AUTO_LOGOUT_MINUTES', 'THERMAL_PRINT_WIDTH'],
}

const CATEGORY_ICONS = {
  'Stock & Inventory': 'warehouse',
  'Sales & Billing':   'point_of_sale',
  'GST & Tax':         'account_balance',
  'System & Security': 'security',
}

const fmtType = (t) => t === 'BOOLEAN' ? '🔘 Toggle' : t === 'NUMBER' ? '🔢 Number' : '📝 Text'

export default function AppConfigPage() {
  const { isOwner, user }  = useAuth()
  const navigate           = useNavigate()

  const [options,       setOptions]       = useState([])
  const [users,         setUsers]         = useState([])
  const [selectedUser,  setSelectedUser]  = useState('')  // for user-level view
  const [loading,       setLoading]       = useState(true)
  const [saving,        setSaving]        = useState({})
  const [search,        setSearch]        = useState('')
  const [typeFilter,    setTypeFilter]    = useState('ALL')  // ALL | BOOLEAN | NUMBER
  const [levelFilter,   setLevelFilter]   = useState('ALL')  // ALL | SITE | USER | DEFAULT
  const [showHelp,      setShowHelp]      = useState(false)
  const [seeding,       setSeeding]       = useState(false)
  const [viewMode,      setViewMode]      = useState('grid') // 'grid' | 'oracle'

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <span className="material-symbols-outlined text-5xl text-error/30">lock</span>
        <p className="text-on-surface-variant text-sm">Access denied — Owner role required</p>
        <button onClick={() => navigate('/dashboard')} className="btn-secondary text-xs">Dashboard</button>
      </div>
    )
  }

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [optsRes, usersRes] = await Promise.allSettled([
        profileOptionApi.getAllWithUser(selectedUser || undefined),
        userApi.getAll(),
      ])
      if (optsRes.status  === 'fulfilled') setOptions(Array.isArray(optsRes.value.data)  ? optsRes.value.data  : [])
      if (usersRes.status === 'fulfilled') setUsers(Array.isArray(usersRes.value.data)  ? usersRes.value.data : [])
    } catch {
      toast.error('Failed to load configuration')
      setOptions([])
    } finally { setLoading(false) }
  }, [selectedUser])

  useEffect(() => { loadAll() }, [loadAll])

  /* ── Save site value ──────────────────────────────────── */
  const handleSaveSite = async (code, value) => {
    setSaving(p => ({ ...p, [`site_${code}`]: true }))
    try {
      await profileOptionApi.set(code, { value: String(value) })
      setOptions(prev => prev.map(o =>
        o.code === code
          ? { ...o, siteValue: String(value), siteOverridden: true,
              effectiveValue:  o.userValue ?? String(value),
              effectiveSource: o.userValue ? 'USER' : 'SITE',
              currentValue:    o.userValue ?? String(value),
            }
          : o
      ))
      toast.success(`${code} site value saved`)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Save failed')
    } finally { setSaving(p => ({ ...p, [`site_${code}`]: false })) }
  }

  /* ── Save user value ──────────────────────────────────── */
  const handleSaveUser = async (code, value) => {
    if (!selectedUser) { toast.error('Select a user first'); return }
    setSaving(p => ({ ...p, [`user_${code}`]: true }))
    try {
      await profileOptionApi.setUser(code, { value: String(value), username: selectedUser })
      setOptions(prev => prev.map(o =>
        o.code === code
          ? { ...o, userValue: String(value), userOverridden: true,
              effectiveValue:  String(value),
              effectiveSource: 'USER',
              currentValue:    String(value),
            }
          : o
      ))
      toast.success(`${code} user override saved for ${selectedUser}`)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Save failed')
    } finally { setSaving(p => ({ ...p, [`user_${code}`]: false })) }
  }

  /* ── Reset site ───────────────────────────────────────── */
  const handleResetSite = async (code, defaultValue) => {
    if (!window.confirm(`Reset ${code} to default: "${defaultValue}"?`)) return
    setSaving(p => ({ ...p, [`site_${code}`]: true }))
    try {
      await profileOptionApi.reset(code)
      setOptions(prev => prev.map(o =>
        o.code === code
          ? { ...o, siteValue: null, siteOverridden: false,
              effectiveValue:  o.userValue ?? o.defaultValue,
              effectiveSource: o.userValue ? 'USER' : 'DEFAULT',
              currentValue:    o.userValue ?? o.defaultValue,
            }
          : o
      ))
      toast.success('Reset to default')
    } catch { toast.error('Reset failed') }
    finally { setSaving(p => ({ ...p, [`site_${code}`]: false })) }
  }

  /* ── Reset user ───────────────────────────────────────── */
  const handleResetUser = async (code, defaultValue) => {
    if (!selectedUser) return
    if (!window.confirm(`Remove user override for ${code}?`)) return
    try {
      await profileOptionApi.resetUser(code, { username: selectedUser })
      setOptions(prev => prev.map(o =>
        o.code === code
          ? { ...o, userValue: null, userOverridden: false,
              effectiveValue:  o.siteValue ?? o.defaultValue,
              effectiveSource: o.siteValue ? 'SITE' : 'DEFAULT',
            }
          : o
      ))
      toast.success('User override removed')
    } catch { toast.error('Failed') }
  }

  /* ── Seed defaults ────────────────────────────────────── */
  const handleSeed = async () => {
    setSeeding(true)
    try {
      const r = await fetch('/api/users/seed-profile-options', {
        method:  'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type':  'application/json',
          'x-branch-id':   localStorage.getItem('activeBranchId') || '',
        },
      })
      const data = await r.json()
      toast.success(data.message || 'Defaults seeded')
      loadAll()
    } catch { toast.error('Seed failed') }
    finally { setSeeding(false) }
  }

  /* ── Filter options ───────────────────────────────────── */
  const filtered = options.filter(o => {
    const q = search.toLowerCase()
    const matchSearch  = !q || o.code.toLowerCase().includes(q) || o.label.toLowerCase().includes(q)
    const matchType    = typeFilter  === 'ALL' || o.type  === typeFilter
    const matchLevel   = levelFilter === 'ALL' ||
      (levelFilter === 'SITE'    && o.siteOverridden) ||
      (levelFilter === 'USER'    && o.userOverridden) ||
      (levelFilter === 'DEFAULT' && !o.siteOverridden && !o.userOverridden)
    return matchSearch && matchType && matchLevel
  })

  /* ── Group options ────────────────────────────────────── */
  const getGrouped = () => {
    const groups  = {}
    const allCodes= Object.values(CATEGORY_MAP).flat()

    Object.entries(CATEGORY_MAP).forEach(([cat, codes]) => {
      const items = filtered.filter(o => codes.includes(o.code))
      if (items.length > 0) groups[cat] = items
    })

    const other = filtered.filter(o => !allCodes.includes(o.code))
    if (other.length > 0) groups['Other'] = other

    return groups
  }

  const grouped = getGrouped()

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── Header ────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            Application Profile Configuration
            <button onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">Oracle-style system settings — changes apply instantly</p>
        </div>
        <div className="flex items-center gap-2">
          {options.length === 0 && (
            <button onClick={handleSeed} disabled={seeding} className="btn-secondary gap-1.5 text-xs">
              <span className="material-symbols-outlined text-sm">auto_fix_high</span>
              {seeding ? 'Seeding...' : 'Seed Defaults'}
            </button>
          )}
          <button onClick={loadAll} className="btn-ghost p-2" title="Refresh">
            <span className="material-symbols-outlined text-sm">refresh</span>
          </button>
        </div>
      </div>

      {/* ── Help Panel ────────────────────────────────── */}
      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <div>
              <p className="text-on-surface text-sm font-semibold mb-2">How Profile Configuration Works</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
                {[
                  { source: 'DEFAULT', color: 'text-outline bg-outline/10 border-outline/20', icon: '⚪',
                    title: 'Default Value', desc: 'Factory setting — applies when no override exists' },
                  { source: 'SITE', color: 'text-primary bg-primary/10 border-primary/20', icon: '🔵',
                    title: 'Site Override', desc: 'Applies to ALL users unless a user override exists' },
                  { source: 'USER', color: 'text-emerald-600 bg-emerald-400/10 border-emerald-400/20', icon: '🟢',
                    title: 'User Override', desc: 'Highest priority — applies to that specific user only' },
                ].map(({ source, color, icon, title, desc }) => (
                  <div key={source} className={`rounded-xl border p-3 ${color}`}>
                    <p className="font-semibold text-sm">{icon} {title}</p>
                    <p className="text-xs mt-1 opacity-80">{desc}</p>
                  </div>
                ))}
              </div>
              <p className="text-on-surface-variant text-xs mt-3">
                <strong>Priority:</strong> USER → SITE → DEFAULT (highest to lowest)
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Filters row ───────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input className="input-field pl-9 py-2 text-xs" placeholder="Search by code or label..."
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>

        {/* Type filter */}
        <div className="flex items-center gap-1">
          {['ALL','BOOLEAN','NUMBER'].map(t => (
            <button key={t} onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                ${typeFilter === t ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:bg-surface-container'}`}>
              {t === 'ALL' ? 'All Types' : t === 'BOOLEAN' ? '🔘 Toggle' : '🔢 Number'}
            </button>
          ))}
        </div>

        {/* Level filter */}
        <div className="flex items-center gap-1">
          {[
            { v:'ALL',     l:'All Levels' },
            { v:'DEFAULT', l:'⚪ Default' },
            { v:'SITE',    l:'🔵 Site' },
            { v:'USER',    l:'🟢 User' },
          ].map(({ v, l }) => (
            <button key={v} onClick={() => setLevelFilter(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                ${levelFilter === v ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:bg-surface-container'}`}>
              {l}
            </button>
          ))}
        </div>

        {/* User selector for USER-level view */}
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-on-surface-variant text-xs">User override view:</span>
          <select className="select-field text-xs py-1.5 min-w-[160px]"
            value={selectedUser} onChange={e => setSelectedUser(e.target.value)}>
            <option value="">No user selected</option>
            {users.map(u => (
              <option key={u.id} value={u.email}>
                {u.firstName} {u.lastName} ({u.role})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Content ───────────────────────────────────── */}
      {loading ? (
        <div className="glass-card p-12 text-center">
          <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" />
          <p className="text-outline text-sm">Loading configuration...</p>
        </div>
      ) : options.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-4">
          <span className="material-symbols-outlined text-5xl text-outline/30 block">tune</span>
          <p className="text-outline text-sm">No configuration options found</p>
          <p className="text-on-surface-variant text-xs">Run "Seed Defaults" to populate system settings</p>
          <button onClick={handleSeed} disabled={seeding} className="btn-primary">
            <span className="material-symbols-outlined text-sm">auto_fix_high</span>
            {seeding ? 'Seeding...' : 'Seed Default Options'}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-8 text-center text-outline text-sm">
          No options match your filters
          <button onClick={() => { setSearch(''); setTypeFilter('ALL'); setLevelFilter('ALL') }}
            className="ml-2 text-primary text-xs hover:underline">Clear filters</button>
        </div>
      ) : (
        /* ── Oracle-style grid ── */
        <div className="space-y-5">
          {Object.entries(grouped).map(([category, items]) => (
            <div key={category} className="glass-card overflow-hidden">
              {/* Category header */}
              <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary text-sm">
                    {CATEGORY_ICONS[category] || 'tune'}
                  </span>
                </div>
                <div>
                  <h3 className="text-on-surface font-bold text-sm">{category}</h3>
                  <p className="text-outline text-[10px]">{items.length} option{items.length !== 1 ? 's' : ''}</p>
                </div>
              </div>

              {/* ── Oracle-style table ── */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-outline-variant/10 bg-surface-container/40">
                      <th className="px-4 py-2.5 text-left text-outline font-medium whitespace-nowrap">Code</th>
                      <th className="px-4 py-2.5 text-left text-outline font-medium">Label / Description</th>
                      <th className="px-3 py-2.5 text-center text-outline font-medium">Type</th>
                      <th className="px-3 py-2.5 text-center text-outline font-medium">Default</th>
                      <th className="px-3 py-2.5 text-center text-outline font-medium min-w-[140px]">
                        🔵 Site Value
                      </th>
                      <th className="px-3 py-2.5 text-center text-outline font-medium min-w-[140px]">
                        🟢 User Value
                        {selectedUser && <span className="block text-[10px] text-primary">({selectedUser.split('@')[0]})</span>}
                      </th>
                      <th className="px-3 py-2.5 text-center text-outline font-medium">Effective</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/8">
                    {items.map(opt => (
                      <OracleRow
                        key={opt.code}
                        option={opt}
                        selectedUser={selectedUser}
                        savingSite={saving[`site_${opt.code}`]}
                        savingUser={saving[`user_${opt.code}`]}
                        onSaveSite={handleSaveSite}
                        onSaveUser={handleSaveUser}
                        onResetSite={handleResetSite}
                        onResetUser={handleResetUser}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── Oracle Row Component ─────────────────────────────── */
function OracleRow({
  option, selectedUser,
  savingSite, savingUser,
  onSaveSite, onSaveUser,
  onResetSite, onResetUser,
}) {
  const [editSite,    setEditSite]    = useState(false)
  const [editUser,    setEditUser]    = useState(false)
  const [tempSite,    setTempSite]    = useState(option.siteValue  ?? option.defaultValue)
  const [tempUser,    setTempUser]    = useState(option.userValue  ?? option.siteValue ?? option.defaultValue)

  const isBoolean  = option.type === 'BOOLEAN'
  const siteIsTrue = String(option.siteValue ?? option.defaultValue).toLowerCase() === 'true'
  const userIsTrue = String(option.userValue ?? option.siteValue ?? option.defaultValue).toLowerCase() === 'true'

  // Effective value source highlight
  const sourceStyle = {
    USER:    'text-emerald-600 font-bold bg-emerald-400/10 border border-emerald-400/20',
    SITE:    'text-primary font-bold bg-primary/10 border border-primary/20',
    DEFAULT: 'text-outline bg-outline/5 border border-outline/15',
  }[option.effectiveSource || 'DEFAULT']

  return (
    <tr className={`group hover:bg-surface-container/30 transition-colors ${
      option.userOverridden ? 'bg-emerald-400/2' : option.siteOverridden ? 'bg-primary/2' : ''
    }`}>

      {/* Code */}
      <td className="px-4 py-3">
        <span className="font-mono text-[11px] text-outline bg-surface-container px-1.5 py-0.5 rounded">
          {option.code}
        </span>
      </td>

      {/* Label / Description */}
      <td className="px-4 py-3">
        <p className="text-on-surface font-semibold leading-tight">{option.label}</p>
        {option.description && (
          <p className="text-outline text-[10px] mt-0.5 leading-relaxed">{option.description}</p>
        )}
      </td>

      {/* Type */}
      <td className="px-3 py-3 text-center">
        <span className="text-[10px] text-on-surface-variant">{fmtType(option.type)}</span>
      </td>

      {/* Default */}
      <td className="px-3 py-3 text-center">
        <span className="font-mono text-[11px] text-outline">{option.defaultValue ?? '—'}</span>
      </td>

      {/* Site Value — editable ─────────────────────────── */}
      <td className="px-3 py-3 text-center">
        {savingSite ? (
          <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
        ) : isBoolean ? (
          <div className="flex items-center justify-center gap-1">
            <button onClick={() => onSaveSite(option.code, !siteIsTrue)}
              className={`relative w-10 h-5 rounded-full transition-colors border
                ${siteIsTrue ? 'bg-primary/25 border-primary/40' : 'bg-surface-container border-outline-variant/30'}`}>
              <div className={`absolute top-0.5 w-4 h-4 rounded-full transition-all shadow-sm
                ${siteIsTrue ? 'right-0.5 bg-primary' : 'left-0.5 bg-on-surface-variant/40'}`} />
            </button>
            {option.siteOverridden && (
              <button onClick={() => onResetSite(option.code, option.defaultValue)} title="Reset to default"
                className="p-0.5 text-outline hover:text-error transition-colors">
                <span className="material-symbols-outlined text-[14px]">restart_alt</span>
              </button>
            )}
          </div>
        ) : editSite ? (
          <div className="flex items-center gap-1 justify-center">
            <input
              type={option.type === 'NUMBER' ? 'number' : 'text'}
              min={option.min} max={option.max}
              className="input-field w-20 py-0.5 text-xs text-right"
              value={tempSite}
              onChange={e => setTempSite(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter')  { onSaveSite(option.code, tempSite); setEditSite(false) }
                if (e.key === 'Escape') setEditSite(false)
              }}
              autoFocus
            />
            <button onClick={() => { onSaveSite(option.code, tempSite); setEditSite(false) }}
              className="p-0.5 text-emerald-500 hover:bg-emerald-400/10 rounded">
              <span className="material-symbols-outlined text-[14px]">check</span>
            </button>
            <button onClick={() => setEditSite(false)} className="p-0.5 text-outline rounded">
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 justify-center">
            <span className={`font-mono text-[11px] px-1.5 py-0.5 rounded border
              ${option.siteOverridden ? 'text-primary bg-primary/8 border-primary/20' : 'text-outline bg-transparent border-transparent'}`}>
              {option.siteValue ?? <span className="text-outline/50 italic">not set</span>}
            </span>
            <button onClick={() => { setTempSite(option.siteValue ?? option.defaultValue); setEditSite(true) }}
              className="p-0.5 rounded text-outline hover:text-primary transition-colors opacity-0 group-hover:opacity-100">
              <span className="material-symbols-outlined text-[14px]">edit</span>
            </button>
            {option.siteOverridden && (
              <button onClick={() => onResetSite(option.code, option.defaultValue)}
                className="p-0.5 rounded text-outline hover:text-error transition-colors opacity-0 group-hover:opacity-100">
                <span className="material-symbols-outlined text-[14px]">restart_alt</span>
              </button>
            )}
          </div>
        )}
      </td>

      {/* User Value — editable (only if user selected) ── */}
      <td className="px-3 py-3 text-center">
        {!selectedUser ? (
          <span className="text-outline/40 text-[10px] italic">Select user</span>
        ) : savingUser ? (
          <div className="w-4 h-4 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin mx-auto" />
        ) : isBoolean ? (
          <div className="flex items-center justify-center gap-1">
            <button onClick={() => onSaveUser(option.code, !userIsTrue)}
              className={`relative w-10 h-5 rounded-full transition-colors border
                ${userIsTrue ? 'bg-emerald-400/25 border-emerald-400/40' : 'bg-surface-container border-outline-variant/30'}`}>
              <div className={`absolute top-0.5 w-4 h-4 rounded-full transition-all shadow-sm
                ${userIsTrue ? 'right-0.5 bg-emerald-500' : 'left-0.5 bg-on-surface-variant/40'}`} />
            </button>
            {option.userOverridden && (
              <button onClick={() => onResetUser(option.code)} title="Remove user override"
                className="p-0.5 text-outline hover:text-error transition-colors">
                <span className="material-symbols-outlined text-[14px]">restart_alt</span>
              </button>
            )}
          </div>
        ) : editUser ? (
          <div className="flex items-center gap-1 justify-center">
            <input
              type={option.type === 'NUMBER' ? 'number' : 'text'}
              min={option.min} max={option.max}
              className="input-field w-20 py-0.5 text-xs text-right border-emerald-400/40"
              value={tempUser}
              onChange={e => setTempUser(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter')  { onSaveUser(option.code, tempUser); setEditUser(false) }
                if (e.key === 'Escape') setEditUser(false)
              }}
              autoFocus
            />
            <button onClick={() => { onSaveUser(option.code, tempUser); setEditUser(false) }}
              className="p-0.5 text-emerald-500 hover:bg-emerald-400/10 rounded">
              <span className="material-symbols-outlined text-[14px]">check</span>
            </button>
            <button onClick={() => setEditUser(false)} className="p-0.5 text-outline rounded">
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 justify-center">
            <span className={`font-mono text-[11px] px-1.5 py-0.5 rounded border
              ${option.userOverridden ? 'text-emerald-600 bg-emerald-400/8 border-emerald-400/20' : 'text-outline/50 italic'}`}>
              {option.userValue ?? <span className="text-outline/30 italic">not set</span>}
            </span>
            <button onClick={() => { setTempUser(option.userValue ?? option.siteValue ?? option.defaultValue); setEditUser(true) }}
              className="p-0.5 rounded text-outline hover:text-emerald-600 transition-colors opacity-0 group-hover:opacity-100">
              <span className="material-symbols-outlined text-[14px]">edit</span>
            </button>
            {option.userOverridden && (
              <button onClick={() => onResetUser(option.code)}
                className="p-0.5 rounded text-outline hover:text-error transition-colors opacity-0 group-hover:opacity-100">
                <span className="material-symbols-outlined text-[14px]">restart_alt</span>
              </button>
            )}
          </div>
        )}
      </td>

      {/* Effective Value — highlighted by source ─────── */}
      <td className="px-3 py-3 text-center">
        <div className="flex flex-col items-center gap-0.5">
          <span className={`font-mono text-[11px] px-2 py-0.5 rounded-full border ${sourceStyle}`}>
            {option.effectiveValue ?? '—'}
          </span>
          <span className="text-[9px] text-outline uppercase tracking-wider">
            {option.effectiveSource || 'DEFAULT'}
          </span>
        </div>
      </td>
    </tr>
  )
}
