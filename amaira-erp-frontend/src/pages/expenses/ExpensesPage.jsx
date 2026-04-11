// ✅ FIXED: ExpensesPage.jsx
// Phase 3 fix: Cannot read properties of null (reading 'filter')
//
// Root cause: useApiCache returns data=null before first fetch resolves.
// The fetcher `expenseApi.getAll().then(...)` can also return null/undefined
// if the API shape changes. useMemo called .filter() on null → crash.
//
// Fix:
//   1. Fetch wrapper always returns [] (never null)
//   2. Explicit coerce: const expenses = Array.isArray(rawExpenses) ? rawExpenses : []
//   3. Every useMemo depends on the safe `expenses` array

import { useState, useMemo, useCallback } from 'react'
import { expenseApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useApiCache, removeFromCache, prependToCache, updateInCache } from '../../hooks/useApiCache'
import { useDebounce } from '../../hooks/useDebounce'
import { SkeletonTable, ErrorState, EmptyState } from '../../components/ui/Skeleton'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const CATEGORIES = [
  { value: 'RENT',        label: 'Rent' },
  { value: 'SALARY',      label: 'Salary' },
  { value: 'ELECTRICITY', label: 'Electricity / Utilities' },
  { value: 'COURIER',     label: 'Courier / Transport' },
  { value: 'MARKETING',   label: 'Marketing' },
  { value: 'EMBROIDERY',  label: 'Embroidery' },
  { value: 'COMMISSION',  label: 'Commission' },
  { value: 'OTHER',       label: 'Other' },
]

const EMPTY_FORM = {
  title: '', amount: '', category: '',
  expenseDate: new Date().toISOString().split('T')[0],
}

// ✅ FIX: Normalise response — always returns [] never null
const fetchExpenses = () =>
  expenseApi.getAll().then(r => {
    const raw = r?.data
    if (Array.isArray(raw))             return raw
    if (Array.isArray(raw?.expenses))   return raw.expenses
    if (Array.isArray(raw?.data))       return raw.data
    return []
  })

export default function ExpensesPage() {
  const { isOwner, user } = useAuth()
  const canDelete = isOwner
  const canCreate = ['OWNER', 'CASHIER', 'INVENTORY'].includes(user?.role)

  const { data: rawExpenses, loading, error, refresh } =
    useApiCache('expenses', fetchExpenses)

  // ✅ FIX: Always an array — useMemo is safe
  const expenses = useMemo(() =>
    Array.isArray(rawExpenses) ? rawExpenses : [],
  [rawExpenses])

  const [show,       setShow]       = useState(false)
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [editId,     setEditId]     = useState(null)
  const [search,     setSearch]     = useState('')
  const [catFilter,  setCatFilter]  = useState('')

  const debouncedSearch = useDebounce(search, 150)

  // ✅ FIX: useMemo now uses guaranteed `expenses` array
  const filtered = useMemo(() => {
    return expenses.filter(e => {
      const matchSearch = !debouncedSearch ||
        (e.title || e.description || '').toLowerCase().includes(debouncedSearch.toLowerCase())
      const matchCat = !catFilter || e.category === catFilter
      return matchSearch && matchCat
    })
  }, [expenses, debouncedSearch, catFilter])

  const total = useMemo(() =>
    filtered.reduce((s, e) => s + (e.amount || 0), 0),
  [filtered])

  const byCategory = useMemo(() =>
    expenses.reduce((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + (e.amount || 0)
      return acc
    }, {}),
  [expenses])

  const topCategory = useMemo(() => {
    const entries = Object.entries(byCategory)
    if (!entries.length) return null
    return entries.sort((a, b) => b[1] - a[1])[0]
  }, [byCategory])

  const openCreate = useCallback(() => { setEditId(null); setForm(EMPTY_FORM); setShow(true) }, [])
  const openEdit   = useCallback((e) => {
    setEditId(e.id)
    setForm({
      title:       e.title || e.description || '',
      amount:      String(e.amount),
      category:    e.category || '',
      expenseDate: e.expenseDate
        ? e.expenseDate.split('T')[0]
        : new Date().toISOString().split('T')[0],
    })
    setShow(true)
  }, [])

  const handleSubmit = async () => {
    if (!form.title || !form.amount || !form.category) {
      toast.error('Description, amount and category are required'); return
    }
    setSubmitting(true)
    const payload = {
      title:       form.title,
      amount:      parseFloat(form.amount),
      category:    form.category,
      expenseDate: form.expenseDate,
    }
    try {
      if (editId) {
        const r = await expenseApi.update(editId, payload)
        updateInCache('expenses', editId, r?.data?.expense || payload)
        toast.success('Updated')
      } else {
        const r = await expenseApi.create(payload)
        const created = r?.data?.expense || {
          ...payload,
          id:        Date.now().toString(),
          createdAt: new Date().toISOString(),
        }
        prependToCache('expenses', created)
        toast.success('Expense recorded')
      }
      setShow(false); setEditId(null); setForm(EMPTY_FORM)
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to save expense')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = useCallback(async (id) => {
    if (!canDelete) { toast.error('Only Owners can delete'); return }
    if (!window.confirm('Delete this expense? This cannot be undone.')) return

    // ✅ Optimistic remove — instant UI update
    removeFromCache('expenses', id)
    try {
      await expenseApi.delete(id)
      toast.success('Deleted')
    } catch (e) {
      // Rollback on failure
      refresh()
      toast.error(e.response?.data?.message || 'Delete failed')
    }
  }, [canDelete, refresh])

  // First-load skeleton: loading=true AND no cached data yet
  const showSkeleton = loading && expenses.length === 0

  if (error && !loading && expenses.length === 0) {
    return <ErrorState message={error} onRetry={refresh} />
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Expenses</h1>
          <p className="page-subtitle">Track business expenses by branch</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refresh} disabled={loading}
            className="btn-ghost p-2 cursor-pointer" title="Refresh">
            <span className={`material-symbols-outlined text-sm ${loading ? 'animate-spin' : ''}`}>refresh</span>
          </button>
          {canCreate && (
            <button onClick={() => show ? setShow(false) : openCreate()}
              className="btn-primary cursor-pointer">
              <span className="material-symbols-outlined text-base">{show ? 'close' : 'add'}</span>
              {show ? 'Cancel' : 'Add Expense'}
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          {
            label: 'Total Expenses',
            value: showSkeleton ? null : `₹${total.toLocaleString('en-IN')}`,
            color: 'text-error',
          },
          {
            label: 'Transactions',
            value: showSkeleton ? null : filtered.length,
            color: 'text-on-surface',
          },
          {
            label: 'Top Category',
            value: showSkeleton ? null : (topCategory
              ? CATEGORIES.find(c => c.value === topCategory[0])?.label || topCategory[0]
              : '—'),
            color: 'text-tertiary',
          },
        ].map(({ label, value, color }) => (
          <div key={label} className="stat-card">
            {value === null
              ? <div className="h-8 w-20 bg-surface-container-high rounded animate-pulse mb-1" />
              : <p className={`text-2xl font-extrabold ${color}`}>{value}</p>}
            <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Create / Edit Form */}
      {show && (
        <div className="glass-card p-6 max-w-xl animate-slide-up">
          <h3 className="font-bold text-on-surface mb-5 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-base">receipt_long</span>
            {editId ? 'Edit Expense' : 'New Expense'}
          </h3>
          <div className="space-y-4">
            <div>
              <label className="label">Description *</label>
              <input className="input-field" placeholder="What was this expense for?"
                value={form.title}
                onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Amount (₹) *</label>
                <input type="number" min={0} step="0.01" className="input-field" placeholder="0.00"
                  value={form.amount}
                  onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} />
              </div>
              <div>
                <label className="label">Category *</label>
                <select className="select-field" value={form.category}
                  onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                  <option value="">Select...</option>
                  {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Date</label>
              <input type="date" className="input-field" value={form.expenseDate}
                onChange={e => setForm(p => ({ ...p, expenseDate: e.target.value }))} />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setShow(false); setEditId(null); setForm(EMPTY_FORM) }}
                className="btn-secondary flex-1 justify-center cursor-pointer">
                Cancel
              </button>
              <button onClick={handleSubmit} disabled={submitting}
                className="btn-primary flex-1 justify-center cursor-pointer">
                {submitting
                  ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  : (editId ? 'Save Changes' : 'Record Expense')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
          <input className="input-field pl-9 py-2 text-xs" placeholder="Search description..."
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="select-field py-2 text-xs w-auto" value={catFilter}
          onChange={e => setCatFilter(e.target.value)}>
          <option value="">All Categories</option>
          {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
          <h3 className="font-bold text-on-surface text-sm">
            Expense History
            {!showSkeleton && (
              <span className="ml-2 text-outline font-normal text-xs">({filtered.length})</span>
            )}
          </h3>
          {!showSkeleton && (
            <p className="text-error text-sm font-bold">
              Total: ₹{total.toLocaleString('en-IN')}
            </p>
          )}
          {loading && expenses.length > 0 && (
            <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          )}
        </div>

        {showSkeleton ? (
          <table className="table"><SkeletonTable cols={5} rows={6} /></table>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No expenses found"
            description={search ? 'No results for your search' : 'Start by recording your first expense'}
            action={canCreate ? openCreate : undefined}
            actionLabel="Add Expense"
          />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Description</th><th>Category</th><th>Amount</th>
                <th>Date</th><th className="w-20"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(e => (
                <tr key={e.id} className="group">
                  <td className="text-on-surface text-xs font-medium">{e.title || e.description || '—'}</td>
                  <td>
                    <span className="badge badge-cyan">
                      {CATEGORIES.find(c => c.value === e.category)?.label || e.category || '—'}
                    </span>
                  </td>
                  <td>
                    <span className="text-error font-bold">
                      ₹{(e.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </td>
                  <td className="text-outline text-xs">
                    {e.expenseDate ? format(new Date(e.expenseDate), 'dd MMM yyyy') : '—'}
                  </td>
                  <td>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canCreate && (
                        <button onClick={() => openEdit(e)}
                          className="p-1.5 rounded hover:bg-primary/10 text-outline hover:text-primary transition-colors cursor-pointer">
                          <span className="material-symbols-outlined text-sm">edit</span>
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => handleDelete(e.id)}
                          className="p-1.5 rounded hover:bg-error/10 text-outline hover:text-error transition-colors cursor-pointer">
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
