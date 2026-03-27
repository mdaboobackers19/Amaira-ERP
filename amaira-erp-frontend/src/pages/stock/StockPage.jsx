import { useEffect, useState } from 'react'
import { stockApi, variantApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { CheckCircle, XCircle, Clock, BookOpen, Plus } from 'lucide-react'
import toast from 'react-hot-toast'

export default function StockPage() {
  const { isOwner, isInventory, user } = useAuth()
  // INVENTORY user only sees Ledger + Add Stock. OWNER sees all.
  const availableTabs = isOwner
    ? ['Pending', 'Ledger', 'Add Stock']
    : ['Ledger', 'Add Stock']

  const [tab,        setTab]        = useState(availableTabs[0])
  const [pending,    setPending]    = useState([])
  const [ledger,     setLedger]     = useState([])
  const [variants,   setVariants]   = useState([])
  const [loading,    setLoading]    = useState(false)
  const [form,       setForm]       = useState({ variantId: '', quantity: '', type: 'PURCHASE' })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => { fetchData() }, [tab])

  // Always load variants for Add Stock
  useEffect(() => {
    variantApi.getAll()
      .then(r => setVariants(r.data))
      .catch(() => toast.error('Failed to load variants'))
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      if (tab === 'Pending' && isOwner) {
        const r = await stockApi.getPending(); setPending(r.data)
      } else if (tab === 'Ledger') {
        const r = await stockApi.getLedger(); setLedger(r.data)
      }
    } catch { toast.error('Failed to load') }
    finally { setLoading(false) }
  }

  const handleApprove = async (id) => {
    try { await stockApi.approve({ movementId: id }); toast.success('Approved'); fetchData() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
  }
  const handleReject = async (id) => {
    try { await stockApi.reject({ movementId: id }); toast.success('Rejected'); fetchData() }
    catch (e) { toast.error(e.response?.data?.message || 'Failed') }
  }
  const handleCreate = async () => {
    if (!form.variantId || !form.quantity) { toast.error('Select variant and enter quantity'); return }
    setSubmitting(true)
    try {
      await stockApi.create({ ...form, quantity: Number(form.quantity) })
      toast.success(isOwner ? 'Stock added & auto-approved' : 'Stock submitted for approval')
      setForm({ variantId: '', quantity: '', type: 'PURCHASE' })
      fetchData()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setSubmitting(false) }
  }

  const statusBadge = (s) => ({
    APPROVED: <span className="badge badge-green">Approved</span>,
    REJECTED: <span className="badge badge-red">Rejected</span>,
    PENDING:  <span className="badge badge-yellow">Pending</span>,
  }[s] || <span className="badge">{s}</span>)

  const typeBadge = (t) => {
    const colors = { PURCHASE:'badge-blue', SALE:'badge-cyan', RETURN:'badge-green', ADJUST:'badge-yellow', TRANSFER:'badge' }
    return <span className={`badge ${colors[t] || 'badge'}`}>{t}</span>
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="page-title">Stock Management</h1>
        <p className="page-subtitle">
          {isOwner ? 'Manage approvals, ledger and stock entries' : 'Add stock entries and view ledger'}
        </p>
      </div>

      {/* Tabs — only show tabs relevant to role */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {availableTabs.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-2
              ${tab === t ? 'bg-primary/15 text-primary-dim border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            {t === 'Pending'   && <Clock     size={13} />}
            {t === 'Ledger'    && <BookOpen  size={13} />}
            {t === 'Add Stock' && <Plus      size={13} />}
            {t}
            {t === 'Pending' && pending.length > 0 && (
              <span className="bg-brand-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
                {pending.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Pending Approvals (OWNER only) ── */}
      {tab === 'Pending' && isOwner && (
        <div className="card">
          <div className="card-header"><h3 className="text-on-surface font-medium text-sm">Pending Approvals</h3></div>
          <div className="table-container rounded-none border-0">
            {loading ? <LoadRow /> : pending.length === 0
              ? <EmptyRow label="No pending stock" />
              : (
              <table className="table">
                <thead><tr><th>Product</th><th>Type</th><th>Qty</th><th>Submitted By</th><th>Date</th><th>Actions</th></tr></thead>
                <tbody>
                  {pending.map(m => (
                    <tr key={m.id}>
                      <td>
                        <p className="primary-text">{m.variant?.product?.name || '—'}</p>
                        <p className="text-outline text-[10px]">{m.variant?.size} / {m.variant?.color}</p>
                      </td>
                      <td>{typeBadge(m.type)}</td>
                      <td><span className="primary-text">{m.quantity}</span></td>
                      <td className="text-outline text-xs">{m.createdBy}</td>
                      <td className="text-outline text-xs">{new Date(m.createdAt).toLocaleDateString('en-IN')}</td>
                      <td>
                        <div className="flex items-center gap-3">
                          <button onClick={() => handleApprove(m.id)}
                            className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition-colors">
                            <CheckCircle size={13} /> Approve
                          </button>
                          <button onClick={() => handleReject(m.id)}
                            className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 transition-colors">
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── Ledger ── */}
      {tab === 'Ledger' && (
        <div className="card">
          <div className="card-header"><h3 className="text-on-surface font-medium text-sm">Stock Ledger</h3></div>
          <div className="table-container rounded-none border-0">
            {loading ? <LoadRow /> : ledger.length === 0
              ? <EmptyRow label="No entries" />
              : (
              <table className="table">
                <thead><tr><th>Product</th><th>Type</th><th>Qty</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {ledger.map(m => (
                    <tr key={m.id}>
                      <td>
                        <p className="primary-text">{m.variant?.product?.name || '—'}</p>
                        <p className="text-outline text-[10px]">{m.variant?.size} / {m.variant?.color}</p>
                      </td>
                      <td>{typeBadge(m.type)}</td>
                      <td className={`font-medium ${['PURCHASE','RETURN'].includes(m.type) ? 'text-emerald-400' : 'text-red-400'}`}>
                        {['PURCHASE','RETURN'].includes(m.type) ? '+' : '-'}{m.quantity}
                      </td>
                      <td>{statusBadge(m.status)}</td>
                      <td className="text-outline text-xs">{new Date(m.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── Add Stock ── */}
      {tab === 'Add Stock' && (
        <div className="card max-w-lg">
          <div className="card-header"><h3 className="text-on-surface font-medium text-sm">Add Stock Entry</h3></div>
          <div className="card-body space-y-4">
            <div>
              <label className="label">Product Variant</label>
              {variants.length === 0
                ? <p className="text-outline text-xs py-2">Loading variants...</p>
                : (
                <select className="select-field" value={form.variantId}
                  onChange={e => setForm(p => ({ ...p, variantId: e.target.value }))}>
                  <option value="">Select variant...</option>
                  {variants.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.product?.name} — {v.size} / {v.color} [{v.barcode}]
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="label">Movement Type</label>
              <select className="select-field" value={form.type}
                onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>
                <option value="PURCHASE">PURCHASE</option>
                <option value="ADJUST">ADJUST</option>
                <option value="RETURN">RETURN</option>
              </select>
            </div>
            <div>
              <label className="label">Quantity</label>
              <input type="number" min={1} className="input-field" placeholder="Enter quantity"
                value={form.quantity}
                onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))} />
            </div>
            <button onClick={handleCreate} disabled={submitting} className="btn-primary w-full justify-center py-2.5">
              {submitting ? 'Submitting...' : 'Submit Stock Entry'}
            </button>
            <p className="text-outline text-xs text-center">
              {isOwner ? '✓ As OWNER, stock will be auto-approved.' : 'Stock will be sent to OWNER for approval.'}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

const LoadRow  = () => <div className="p-8 text-center text-outline text-sm">Loading...</div>
const EmptyRow = ({ label }) => <div className="p-8 text-center text-outline text-sm">{label}</div>
