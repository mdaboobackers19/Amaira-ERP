// ✅ ENHANCED: ExpensesPage.jsx
// New: Column customization (show/hide/reorder)
// New: Approval metadata (createdBy, date) visible via row click drawer

import { useEffect, useState } from 'react'
import { expenseApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useColumnConfig } from '../../hooks/useColumnConfig'
import ColumnCustomizer from '../../components/ui/ColumnCustomizer'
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

const DEFAULT_COLS = [
  { id: 'title',    label: 'Description', visible: true, required: true },
  { id: 'category', label: 'Category',    visible: true },
  { id: 'amount',   label: 'Amount',      visible: true, required: true },
  { id: 'date',     label: 'Date',        visible: true },
  { id: 'createdBy',label: 'Recorded By', visible: false },
  { id: 'actions',  label: 'Actions',     visible: true, required: true },
]

const EMPTY_FORM = {
  title: '', amount: '', category: '',
  expenseDate: new Date().toISOString().split('T')[0],
}

export default function ExpensesPage() {
  const { isOwner, user } = useAuth()
  const canDelete = isOwner
  const canCreate = ['OWNER', 'CASHIER', 'INVENTORY'].includes(user?.role)

  const [expenses,   setExpenses]   = useState([])
  const [loading,    setLoading]    = useState(true)
  const [show,       setShow]       = useState(false)
  const [form,       setForm]       = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [showHelp,   setShowHelp]   = useState(false)
  const [showColConfig, setShowColConfig] = useState(false)
  const [editId,     setEditId]     = useState(null)
  const [deleting,   setDeleting]   = useState(null)
  const [detailExp,  setDetailExp]  = useState(null)
  const [search,     setSearch]     = useState('')
  const [catFilter,  setCatFilter]  = useState('')

  const { columns, visibleColumns, toggleColumn, reorderColumns, resetToDefault } =
    useColumnConfig('expenses', DEFAULT_COLS)

  const load = () => {
    setLoading(true)
    expenseApi.getAll()
      .then(r => setExpenses(Array.isArray(r.data) ? r.data : (r.data?.expenses || [])))
      .catch(() => toast.error('Failed to load expenses'))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const openEdit = (expense) => {
    setEditId(expense.id)
    setForm({
      title:       expense.title || expense.description || '',
      amount:      String(expense.amount),
      category:    expense.category || '',
      expenseDate: expense.expenseDate ? expense.expenseDate.split('T')[0] : new Date().toISOString().split('T')[0],
    })
    setShow(true)
  }

  const openCreate = () => { setEditId(null); setForm(EMPTY_FORM); setShow(true) }

  const handleSubmit = async () => {
    if (!form.title || !form.amount || !form.category) {
      toast.error('Description, amount and category are required'); return
    }
    setSubmitting(true)
    try {
      const payload = {
        title:       form.title,
        amount:      parseFloat(form.amount),
        category:    form.category,
        expenseDate: form.expenseDate,
      }
      if (editId) { await expenseApi.update(editId, payload); toast.success('Updated') }
      else        { await expenseApi.create(payload);          toast.success('Expense recorded') }
      setShow(false); setEditId(null); setForm(EMPTY_FORM)
      load()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setSubmitting(false) }
  }

  const handleDelete = async (id) => {
    if (!canDelete) { toast.error('Only Owners can delete expenses'); return }
    if (!window.confirm('Delete this expense?')) return
    setDeleting(id)
    try { await expenseApi.delete(id); toast.success('Deleted'); load() }
    catch (e) { toast.error(e.response?.data?.message || 'Delete failed') }
    finally { setDeleting(null) }
  }

  const filtered = expenses.filter(e => {
    const matchSearch  = !search   || (e.title||e.description||'').toLowerCase().includes(search.toLowerCase())
    const matchCat     = !catFilter || e.category === catFilter
    return matchSearch && matchCat
  })

  const total       = filtered.reduce((s, e) => s + (e.amount || 0), 0)
  const byCategory  = expenses.reduce((acc, e) => { acc[e.category] = (acc[e.category] || 0) + e.amount; return acc }, {})
  const topCategory = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0]

  const renderCell = (col, e) => {
    switch (col.id) {
      case 'title':
        return (
          <td key="title" className="px-3 py-3">
            <button onClick={() => setDetailExp(detailExp?.id === e.id ? null : e)}
              className="text-left hover:opacity-80 transition-opacity cursor-pointer">
              <p className="text-on-surface text-xs font-medium">{e.title || e.description || '—'}</p>
            </button>
          </td>
        )
      case 'category':
        return (
          <td key="category" className="px-3 py-3">
            <span className="badge badge-cyan text-[10px]">
              {CATEGORIES.find(c => c.value === e.category)?.label || e.category || '—'}
            </span>
          </td>
        )
      case 'amount':
        return <td key="amount" className="px-3 py-3"><span className="text-error font-bold">₹{(e.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span></td>
      case 'date':
        return <td key="date" className="px-3 py-3 text-outline text-xs">{e.expenseDate ? format(new Date(e.expenseDate), 'dd MMM yyyy') : '—'}</td>
      case 'createdBy':
        return <td key="createdBy" className="px-3 py-3 text-on-surface-variant text-xs">{e.user ? `${e.user.firstName} ${e.user.lastName || ''}`.trim() : '—'}</td>
      case 'actions':
        return (
          <td key="actions" className="px-3 py-3">
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              {canCreate && (
                <button onClick={() => openEdit(e)}
                  className="p-1.5 rounded hover:bg-primary/10 text-outline hover:text-primary transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-sm">edit</span>
                </button>
              )}
              {canDelete && (
                <button onClick={() => handleDelete(e.id)} disabled={deleting === e.id}
                  className="p-1.5 rounded hover:bg-error/10 text-outline hover:text-error transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-sm">
                    {deleting === e.id ? 'hourglass_empty' : 'delete'}
                  </span>
                </button>
              )}
            </div>
          </td>
        )
      default: return <td key={col.id} />
    }
  }

  return (
    <>
      {showColConfig && (
        <ColumnCustomizer columns={columns} onToggle={toggleColumn}
          onReorder={reorderColumns} onReset={resetToDefault}
          onClose={() => setShowColConfig(false)} />
      )}

      <div className="space-y-5 animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title flex items-center gap-2">
              Expenses
              <button onClick={() => setShowHelp(!showHelp)}
                className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
                <span className="material-symbols-outlined text-base">help_outline</span>
              </button>
            </h1>
            <p className="page-subtitle">Track business expenses by branch</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowColConfig(true)}
              className="btn-ghost p-2 cursor-pointer" title="Customize columns">
              <span className="material-symbols-outlined text-sm">view_column</span>
            </button>
            {canCreate && (
              <button onClick={() => show ? setShow(false) : openCreate()} className="btn-primary cursor-pointer">
                <span className="material-symbols-outlined text-base">{show ? 'close' : 'add'}</span>
                {show ? 'Cancel' : 'Add Expense'}
              </button>
            )}
          </div>
        </div>

        {showHelp && (
          <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5">info</span>
              <ul className="text-on-surface-variant text-xs space-y-1 list-disc list-inside">
                <li>Record rent, salaries, electricity, marketing and other costs</li>
                <li>Expenses reduce net profit in P&amp;L reports</li>
                <li>Use column icon to show/hide/reorder columns</li>
                <li><strong>Owner only:</strong> Can delete expenses</li>
              </ul>
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Total Expenses',  value: `₹${total.toLocaleString('en-IN')}`, color: 'text-error' },
            { label: 'Transactions',    value: filtered.length, color: 'text-on-surface' },
            { label: 'Top Category',    value: topCategory ? CATEGORIES.find(c => c.value === topCategory[0])?.label || '—' : '—', color: 'text-tertiary' },
          ].map(({ label, value, color }) => (
            <div key={label} className="stat-card">
              <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
              <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        {/* Create/Edit Form */}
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
                  value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Amount (₹) *</label>
                  <input type="number" min={0} step="0.01" className="input-field" placeholder="0.00"
                    value={form.amount} onChange={e => setForm(p => ({ ...p, amount: e.target.value }))} />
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
                <button onClick={() => { setShow(false); setEditId(null); setForm(EMPTY_FORM) }}
                  className="btn-secondary flex-1 justify-center cursor-pointer">Cancel</button>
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
              Expense History <span className="text-outline font-normal">({filtered.length})</span>
            </h3>
            <p className="text-error text-sm font-bold">Total: ₹{total.toLocaleString('en-IN')}</p>
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <div className="w-7 h-7 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" />
              <p className="text-outline text-sm">Loading...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <span className="material-symbols-outlined text-5xl text-outline/20 block">receipt_long</span>
              <p className="text-outline text-sm">No expenses found</p>
            </div>
          ) : (
            <table className="erp-table">
              <thead>
                <tr>
                  {visibleColumns.map(col => (
                    <th key={col.id} className="px-3 py-3 text-left text-outline text-xs font-semibold">{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(e => (
                  <>
                    <tr key={e.id} className="group">
                      {visibleColumns.map(col => renderCell(col, e))}
                    </tr>
                    {detailExp?.id === e.id && (
                      <tr key={`${e.id}-detail`}>
                        <td colSpan={visibleColumns.length} className="px-5 py-3 bg-surface-container/50">
                          <div className="grid grid-cols-3 gap-4 text-xs">
                            {[
                              { label: 'Description', value: e.title || e.description || '—' },
                              { label: 'Category',    value: CATEGORIES.find(c => c.value === e.category)?.label || e.category },
                              { label: 'Amount',      value: `₹${(e.amount||0).toLocaleString('en-IN')}` },
                              { label: 'Date',        value: e.expenseDate ? format(new Date(e.expenseDate), 'dd MMM yyyy') : '—' },
                              { label: 'Recorded By', value: e.user ? `${e.user.firstName} ${e.user.lastName||''}`.trim() : '—' },
                              { label: 'Created At',  value: e.createdAt ? format(new Date(e.createdAt), 'dd MMM yyyy HH:mm') : '—' },
                            ].map(({ label, value }) => (
                              <div key={label}>
                                <p className="text-outline text-[10px] uppercase tracking-wider">{label}</p>
                                <p className="text-on-surface font-medium mt-0.5">{value}</p>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  )
}
