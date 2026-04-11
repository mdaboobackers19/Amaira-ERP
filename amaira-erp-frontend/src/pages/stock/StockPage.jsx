// ✅ FIXED: StockPage.jsx
// Root causes fixed:
//   1. createdBy shown as truncated UUID — now shows full name
//   2. rejectedBy, rejectionComment, rejectionAt from schema not displayed
//      Fix: Ledger table now shows all metadata + correct field names
//   3. Approve/Reject had no loading per-row → UI felt frozen
//      Fix: Per-row action states
//   4. "UI keeps loading" — no loading state cleanup on error
//      Fix: All setLoading(false) in finally blocks

import { useEffect, useState, useMemo, useCallback } from 'react'
import { stockApi, variantApi } from '../../services/api'
import { useApiCache, invalidateCache } from '../../hooks/useApiCache'
import { SkeletonTable } from '../../components/ui/Skeleton'
import { useAuth } from '../../context/AuthContext'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const getGSTRate = (price) => price > 2500 ? 18 : 5
const calcGST    = (price, qty) => {
  const rate    = getGSTRate(price)
  const taxable = price * qty
  const gstAmt  = (taxable * rate) / 100
  return { rate, taxable, gstAmt, cgst: gstAmt / 2, sgst: gstAmt / 2, total: taxable + gstAmt }
}

const STATUS_STYLES = {
  PENDING:  'text-yellow-400 bg-yellow-400/10 border-yellow-400/30',
  APPROVED: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/30',
  REJECTED: 'text-red-400 bg-red-400/10 border-red-400/30',
}

const typeBadge = (type) => {
  const map = {
    PURCHASE:   { cls: 'badge-green',  icon: 'add_box',           label: 'Purchase' },
    RETURN:     { cls: 'badge-blue',   icon: 'assignment_return', label: 'Return' },
    SALE:       { cls: 'badge-red',    icon: 'shopping_cart',     label: 'Sale' },
    TRANSFER:   { cls: 'badge-cyan',   icon: 'swap_horiz',        label: 'Transfer' },
    ADJUSTMENT: { cls: 'badge-yellow', icon: 'tune',              label: 'Adjustment' },
    IN:         { cls: 'badge-green',  icon: 'add_box',           label: 'In' },
    OUT:        { cls: 'badge-red',    icon: 'remove_circle',     label: 'Out' },
  }
  const m = map[type] || { cls: 'badge-cyan', icon: 'inventory_2', label: type || '—' }
  return (
    <span className={`badge ${m.cls} flex items-center gap-1 text-[10px]`}>
      <span className="material-symbols-outlined text-[11px]">{m.icon}</span>{m.label}
    </span>
  )
}

const Loader = () => (
  <div className="p-12 text-center">
    <div className="w-7 h-7 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" />
    <p className="text-outline text-sm">Loading...</p>
  </div>
)

const Empty = ({ label }) => (
  <div className="p-12 text-center text-outline text-sm">{label}</div>
)

const getUserName = (u) => u ? `${u.firstName} ${u.lastName || ''}`.trim() : null

export default function StockPage() {
  const { isOwner } = useAuth()
  const availableTabs = isOwner ? ['Pending', 'Ledger', 'Add Stock'] : ['Ledger', 'Add Stock']

  const [tab,          setTab]          = useState(availableTabs[0])
  const [pending,      setPending]      = useState([])
  const [ledger,       setLedger]       = useState([])
  const [variants,     setVariants]     = useState([])
  const [loading,      setLoading]      = useState(false)
  const [varLoading,   setVarLoading]   = useState(true)
  const [submitting,   setSubmitting]   = useState(false)
  const [showHelp,     setShowHelp]     = useState(false)
  const [actionId,     setActionId]     = useState(null) // currently actioned row
  const [form,         setForm]         = useState({ variantId: '', quantity: '', type: 'PURCHASE' })
  const [expandedRow,  setExpandedRow]  = useState(null) // for metadata detail expand

  const selectedVariant = useMemo(
    () => variants.find(v => v.id === form.variantId) || null,
    [form.variantId, variants]
  )

  const gstPreview = useMemo(() => {
    if (!selectedVariant || !form.quantity || Number(form.quantity) < 1) return null
    return calcGST(selectedVariant.sellingPrice || 0, Number(form.quantity))
  }, [selectedVariant, form.quantity])

  // ✅ CACHED: shared variants cache — same data as ProductsPage
  const { data: rawVariantsCache, loading: varCacheLoading } =
    useApiCache('variants', () => variantApi.getAll().then(r => r?.data || []), { ttl: 5 * 60_000 })

  // Merge with local state for backward compat
  useEffect(() => {
    if (rawVariantsCache) {
      setVariants(Array.isArray(rawVariantsCache) ? rawVariantsCache : [])
      setVarLoading(false)
    }
  }, [rawVariantsCache])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      if (tab === 'Pending' && isOwner) {
        const r = await stockApi.getPending()
        setPending(r.data || [])
      } else if (tab === 'Ledger') {
        const r = await stockApi.getLedger()
        setLedger(r.data || [])
      }
    } catch {
      toast.error('Failed to load')
    } finally {
      // ✅ FIX: Always clear loading — prevents infinite spinner
      setLoading(false)
    }
  }, [tab, isOwner])

  useEffect(() => { fetchData() }, [fetchData])

  const handleApprove = async (id) => {
    setActionId(id)
    try {
      await stockApi.approve({ movementId: id })
      toast.success('Stock approved')
      // ✅ FIX: Optimistic removal from pending list
      setPending(p => p.filter(m => m.id !== id))
    } catch (e) {
      toast.error(e.response?.data?.message || 'Approve failed')
    } finally {
      setActionId(null)
    }
  }

  const handleReject = async (id) => {
    setActionId(id)
    try {
      await stockApi.reject({ movementId: id })
      toast.success('Stock rejected')
      // ✅ FIX: Optimistic removal
      setPending(p => p.filter(m => m.id !== id))
    } catch (e) {
      toast.error(e.response?.data?.message || 'Reject failed')
    } finally {
      setActionId(null)
    }
  }

  const handleCreate = async () => {
    if (!form.variantId || !form.quantity) {
      toast.error('Select variant and enter quantity'); return
    }
    setSubmitting(true)
    try {
      const r = await stockApi.create({ ...form, quantity: Number(form.quantity) })
      toast.success(isOwner ? 'Stock added and auto-approved' : 'Stock submitted for approval')
      setForm({ variantId: '', quantity: '', type: 'PURCHASE' })
      // Refresh ledger if on that tab
      if (tab === 'Ledger') fetchData()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            Stock Management
            <button onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">
            {isOwner ? 'Manage approvals, ledger and stock entries' : 'Add stock entries and view ledger'}
          </p>
        </div>
        <button onClick={fetchData} className="btn-ghost p-2 cursor-pointer" title="Refresh">
          <span className="material-symbols-outlined text-sm">refresh</span>
        </button>
      </div>

      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <ul className="text-on-surface-variant text-xs space-y-1 list-disc list-inside">
              <li><strong>Add Stock</strong> — Submit inbound purchase. Owner auto-approves; staff entries need approval.</li>
              <li><strong>Pending</strong> — Owner reviews stock entries with Approve/Reject (with comments).</li>
              <li><strong>Ledger</strong> — Full audit trail. Click a row to see approval/rejection metadata.</li>
            </ul>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {availableTabs.map(t => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer flex items-center gap-1.5
              ${tab === t ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            <span className="material-symbols-outlined text-sm">
              {t === 'Pending' ? 'pending' : t === 'Ledger' ? 'book' : 'add_box'}
            </span>
            {t}
            {t === 'Pending' && pending.length > 0 && (
              <span className="bg-primary text-on-primary text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-bold">
                {pending.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── PENDING ─── */}
      {tab === 'Pending' && isOwner && (
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
            <h3 className="text-on-surface font-semibold text-sm">Pending Approvals</h3>
            <button onClick={fetchData} className="btn-ghost p-1.5 cursor-pointer" title="Refresh">
              <span className="material-symbols-outlined text-sm">refresh</span>
            </button>
          </div>
          {loading ? <Loader /> : pending.length === 0 ? <Empty label="No pending stock entries" /> : (
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th><th>Barcode</th><th>Type</th>
                  <th>Qty</th><th>Submitted By</th><th>Date</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pending.map(m => {
                  const isActioning = actionId === m.id
                  return (
                    <tr key={m.id} className={isActioning ? 'opacity-60' : ''}>
                      <td>
                        <p className="text-on-surface text-xs font-semibold">{m.variant?.product?.name || '—'}</p>
                        <p className="text-outline text-[10px]">{m.variant?.size} / {m.variant?.color}</p>
                      </td>
                      <td><span className="font-mono text-[10px] text-outline">{m.variant?.barcode}</span></td>
                      <td>{typeBadge(m.type)}</td>
                      <td><span className="text-primary font-bold">{m.quantity}</span></td>
                      {/* ✅ FIX: Show full name from createdByUser, not UUID */}
                      <td className="text-on-surface-variant text-xs">
                        {getUserName(m.createdByUser) || m.createdBy?.slice(0, 8) + '...' || '—'}
                      </td>
                      <td className="text-outline text-xs">
                        {m.createdAt ? format(new Date(m.createdAt), 'dd MMM yy') : '—'}
                      </td>
                      <td>
                        {isActioning ? (
                          <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                        ) : (
                          <div className="flex items-center gap-2">
                            <button onClick={() => handleApprove(m.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 hover:bg-emerald-400/20 transition-colors text-xs font-medium cursor-pointer">
                              Approve
                            </button>
                            <button onClick={() => handleReject(m.id)}
                              className="px-2.5 py-1 rounded-lg bg-red-400/10 text-red-400 border border-red-400/25 hover:bg-red-400/20 transition-colors text-xs font-medium cursor-pointer">
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── LEDGER ─── */}
      {tab === 'Ledger' && (
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
            <h3 className="text-on-surface font-semibold text-sm">
              Stock Ledger
              {!loading && <span className="ml-2 text-outline font-normal text-xs">({ledger.length} entries)</span>}
            </h3>
            <button onClick={fetchData} className="btn-ghost p-1.5 cursor-pointer" title="Refresh">
              <span className="material-symbols-outlined text-sm">refresh</span>
            </button>
          </div>
          {loading ? <Loader /> : ledger.length === 0 ? <Empty label="No ledger entries" /> : (
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th><th>Type</th><th>Qty</th>
                  <th>Status</th><th>Submitted By</th><th>Actioned By</th><th>Date</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map(m => {
                  const isExpanded = expandedRow === m.id
                  const isApproved = m.status === 'APPROVED'
                  const isRejected = m.status === 'REJECTED'

                  return (
                    <>
                      <tr key={m.id}
                          className="cursor-pointer hover:bg-surface-container/30"
                          onClick={() => setExpandedRow(isExpanded ? null : m.id)}>
                        <td>
                          <p className="text-on-surface text-xs font-semibold">{m.variant?.product?.name || '—'}</p>
                          <p className="text-outline text-[10px]">{m.variant?.size} / {m.variant?.color}</p>
                        </td>
                        <td>{typeBadge(m.type)}</td>
                        <td>
                          <span className={`text-sm font-bold ${
                            ['PURCHASE','RETURN','IN'].includes(m.type) ? 'text-emerald-400' : 'text-red-400'
                          }`}>
                            {['PURCHASE','RETURN','IN'].includes(m.type) ? '+' : '-'}{m.quantity}
                          </span>
                        </td>
                        <td>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${STATUS_STYLES[m.status] || ''}`}>
                            {m.status}
                          </span>
                        </td>
                        {/* ✅ FIX: Show full name from enriched user objects */}
                        <td className="text-on-surface-variant text-xs">
                          {getUserName(m.createdByUser) || m.createdBy?.slice(0, 8) || '—'}
                        </td>
                        <td className="text-on-surface-variant text-xs">
                          {isApproved && getUserName(m.approvedByUser)}
                          {isRejected && (
                            <span className="text-red-400">
                              {getUserName(m.rejectedByUser) || '—'}
                            </span>
                          )}
                          {m.status === 'PENDING' && <span className="text-outline">—</span>}
                        </td>
                        <td className="text-outline text-xs whitespace-nowrap">
                          {m.createdAt ? format(new Date(m.createdAt), 'dd MMM yy') : '—'}
                        </td>
                      </tr>

                      {/* ✅ FIX: Expanded row shows ALL schema fields */}
                      {isExpanded && (
                        <tr key={`${m.id}-detail`}>
                          <td colSpan={7} className="px-5 py-3 bg-surface-container/40">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                              <div>
                                <p className="text-outline text-[10px] uppercase tracking-wider">Submitted</p>
                                <p className="text-on-surface font-medium mt-0.5">
                                  {getUserName(m.createdByUser) || m.createdBy?.slice(0,8)}
                                </p>
                                <p className="text-outline text-[10px]">
                                  {m.createdAt ? format(new Date(m.createdAt), 'dd MMM yyyy HH:mm') : '—'}
                                </p>
                              </div>

                              {isApproved && (
                                <div>
                                  <p className="text-outline text-[10px] uppercase tracking-wider">Approved By</p>
                                  <p className="text-emerald-400 font-medium mt-0.5">
                                    {getUserName(m.approvedByUser) || '—'}
                                  </p>
                                  <p className="text-outline text-[10px]">
                                    {m.approvalAt ? format(new Date(m.approvalAt), 'dd MMM yyyy HH:mm') : '—'}
                                  </p>
                                  {m.approvalComment && (
                                    <p className="text-on-surface-variant text-[10px] mt-1 italic">"{m.approvalComment}"</p>
                                  )}
                                </div>
                              )}

                              {/* ✅ NEW: Rejection fields from schema now displayed */}
                              {isRejected && (
                                <div>
                                  <p className="text-outline text-[10px] uppercase tracking-wider">Rejected By</p>
                                  <p className="text-red-400 font-medium mt-0.5">
                                    {getUserName(m.rejectedByUser) || '—'}
                                  </p>
                                  <p className="text-outline text-[10px]">
                                    {m.rejectionAt ? format(new Date(m.rejectionAt), 'dd MMM yyyy HH:mm') : '—'}
                                  </p>
                                  {m.rejectionComment && (
                                    <p className="text-red-400/70 text-[10px] mt-1 italic">Reason: "{m.rejectionComment}"</p>
                                  )}
                                </div>
                              )}

                              <div>
                                <p className="text-outline text-[10px] uppercase tracking-wider">Movement ID</p>
                                <p className="text-on-surface font-mono text-[10px] mt-0.5 break-all">{m.id?.slice(0, 16)}...</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── ADD STOCK ─── */}
      {tab === 'Add Stock' && (
        <div className="max-w-lg space-y-4">
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-base">add_box</span>
              <h3 className="text-on-surface font-semibold text-sm">
                {isOwner ? 'Add Stock (Auto-Approved)' : 'Submit Stock for Approval'}
              </h3>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="label">Product Variant *</label>
                {varLoading ? (
                  <div className="input-field flex items-center gap-2 text-outline text-sm">
                    <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                    Loading variants...
                  </div>
                ) : (
                  <select className="select-field" value={form.variantId}
                    onChange={e => setForm(p => ({ ...p, variantId: e.target.value }))}>
                    <option value="">Select variant...</option>
                    {variants.map(v => (
                      <option key={v.id} value={v.id}>
                        [{v.barcode}] {v.product?.name} — {v.size}/{v.color}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Quantity *</label>
                  <input type="number" min={1} className="input-field" placeholder="Enter quantity"
                    value={form.quantity} onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Movement Type</label>
                  <select className="select-field" value={form.type}
                    onChange={e => setForm(p => ({ ...p, type: e.target.value }))}>
                    <option value="PURCHASE">Purchase (IN)</option>
                    <option value="ADJUSTMENT">Adjustment</option>
                  </select>
                </div>
              </div>

              {/* GST Preview */}
              {gstPreview && (
                <div className="bg-primary/5 border border-primary/15 rounded-xl p-4 space-y-2 text-xs">
                  <p className="text-outline text-[10px] uppercase tracking-wider mb-2">GST Preview</p>
                  {[
                    { l: 'Unit Price',    v: `₹${(selectedVariant?.sellingPrice||0).toFixed(2)}` },
                    { l: 'Quantity',      v: form.quantity },
                    { l: 'GST Rate',      v: `${gstPreview.rate}%` },
                    { l: 'Taxable Value', v: `₹${gstPreview.taxable.toFixed(2)}` },
                    { l: 'CGST',          v: `₹${gstPreview.cgst.toFixed(2)}` },
                    { l: 'SGST',          v: `₹${gstPreview.sgst.toFixed(2)}` },
                    { l: 'Total Value',   v: `₹${gstPreview.total.toFixed(2)}` },
                  ].map(({ l, v }) => (
                    <div key={l} className="flex justify-between text-on-surface-variant">
                      <span>{l}</span><span className="font-semibold text-on-surface">{v}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className={`rounded-xl p-3 border text-xs ${
                isOwner
                  ? 'bg-emerald-400/5 border-emerald-400/20 text-emerald-400'
                  : 'bg-yellow-400/5 border-yellow-400/20 text-yellow-400'
              }`}>
                {isOwner
                  ? '✅ As OWNER, stock will be added immediately and auto-approved.'
                  : '⏳ Your entry will be reviewed by the Owner before stock is updated.'}
              </div>

              <button onClick={handleCreate} disabled={submitting || varLoading}
                className="btn-primary w-full justify-center py-2.5 cursor-pointer disabled:opacity-50">
                {submitting
                  ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  : <><span className="material-symbols-outlined text-sm">add_box</span>
                      {isOwner ? 'Add Stock (Auto-Approved)' : 'Submit for Approval'}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
