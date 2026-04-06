// ✅ COMPLETE: TransfersPage.jsx
// Features:
//   1. Multi-step workflow: PENDING → INITIATED → APPROVED (with comment)
//   2. ApprovalDrawer with metadata (createdBy, approvedBy, timestamps, comments)
//   3. Column customization (show/hide/reorder)
//   4. OWNER can approve directly to APPROVED (skips INITIATED)
//   5. INVENTORY can move PENDING → INITIATED
//   6. Status badges for all states including INITIATED

import { useState, useEffect, useCallback } from 'react'
import { transferApi, variantApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useColumnConfig } from '../../hooks/useColumnConfig'
import ColumnCustomizer from '../../components/ui/ColumnCustomizer'
import ApprovalDrawer from '../../components/ui/ApprovalDrawer'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const STATUS_STYLES = {
  PENDING:   'bg-yellow-400/15 text-yellow-400 border-yellow-400/30',
  INITIATED: 'bg-blue-400/15 text-blue-400 border-blue-400/30',
  APPROVED:  'bg-emerald-400/15 text-emerald-400 border-emerald-400/30',
  REJECTED:  'bg-red-400/15 text-red-400 border-red-400/30',
}

const STATUS_ICONS = {
  PENDING: 'hourglass_empty', INITIATED: 'sync',
  APPROVED: 'check_circle', REJECTED: 'cancel',
}

const DEFAULT_COLS = [
  { id: 'date',       label: 'Date',     visible: true,  required: false },
  { id: 'from',       label: 'From',     visible: true,  required: true  },
  { id: 'to',         label: 'To',       visible: true,  required: true  },
  { id: 'items',      label: 'Items',    visible: true,  required: false },
  { id: 'status',     label: 'Status',   visible: true,  required: true  },
  { id: 'createdBy',  label: 'Requested By', visible: true },
  { id: 'approvedBy', label: 'Approved By',  visible: false },
  { id: 'actions',    label: 'Actions',  visible: true,  required: true  },
]

export default function TransfersPage() {
  const { isOwner, activeBranch, user } = useAuth()
  const isInventory = user?.role === 'INVENTORY'

  const tabs = ['Create', 'History', ...((isOwner || isInventory) ? ['Approve'] : [])]

  const [tab,           setTab]           = useState('Create')
  const [variants,      setVariants]      = useState([])
  const [transfers,     setTransfers]     = useState([])
  const [allBranches,   setAllBranches]   = useState([])
  const [branchesLoading, setBranchesLoading] = useState(true)
  const [loading,       setLoading]       = useState(false)
  const [showHelp,      setShowHelp]      = useState(false)
  const [showColConfig, setShowColConfig] = useState(false)
  const [drawerItem,    setDrawerItem]    = useState(null)
  const [form,          setForm]          = useState({ variantId: '', quantity: '', toBranchId: '', comment: '' })
  const [submitting,    setSubmitting]    = useState(false)
  const [searchQ,       setSearchQ]       = useState('')
  const [stockResults,  setStockResults]  = useState([])
  const [searching,     setSearching]     = useState(false)

  const { columns, visibleColumns, toggleColumn, reorderColumns, resetToDefault } =
    useColumnConfig('transfers', DEFAULT_COLS)

  useEffect(() => {
    const init = async () => {
      setBranchesLoading(true)
      const [varRes, branchRes] = await Promise.allSettled([
        variantApi.getAll(),
        api.get('/branch/all'),
      ])
      if (varRes.status    === 'fulfilled') setVariants(varRes.value.data || [])
      if (branchRes.status === 'fulfilled') setAllBranches(branchRes.value.data || [])
      setBranchesLoading(false)
    }
    init()
  }, [])

  useEffect(() => {
    if (tab === 'History' || tab === 'Approve') fetchTransfers()
  }, [tab])

  const fetchTransfers = useCallback(async () => {
    setLoading(true)
    try {
      const r = await transferApi.getAll()
      setTransfers(r.data || [])
    } catch { toast.error('Failed to load transfers') }
    finally { setLoading(false) }
  }, [])

  const handleStockSearch = async () => {
    if (!searchQ.trim()) return
    setSearching(true)
    try {
      const r = await variantApi.getAll()
      const q = searchQ.toLowerCase()
      const matched = (r.data || []).filter(v =>
        v.barcode?.toLowerCase().includes(q) ||
        v.product?.name?.toLowerCase().includes(q) ||
        v.size?.toLowerCase().includes(q)
      )
      setStockResults(matched.map(v => ({
        variantId: v.id, barcode: v.barcode,
        name: v.product?.name, size: v.size, color: v.color,
        branchStocks: v.branchStocks || [],
      })))
      if (!matched.length) toast.error('No matching variants found')
    } catch { toast.error('Search failed') }
    finally { setSearching(false) }
  }

  const handleCreate = async () => {
    if (!form.variantId || !form.quantity || !form.toBranchId) {
      toast.error('All fields are required'); return
    }
    setSubmitting(true)
    try {
      await transferApi.create({
        toBranchId: form.toBranchId,
        items:      [{ variantId: form.variantId, quantity: Number(form.quantity) }],
        comment:    form.comment || undefined,
      })
      toast.success('Transfer request created')
      setForm({ variantId: '', quantity: '', toBranchId: '', comment: '' })
      fetchTransfers()
      setTab('History')
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setSubmitting(false) }
  }

  const handleApprove = async (id, comment) => {
    try {
      const r = await transferApi.approve({ transferId: id, comment })
      toast.success(r.data?.message || 'Transfer approved')
      setDrawerItem(null)
      fetchTransfers()
    } catch (e) { toast.error(e.response?.data?.message || 'Approval failed') }
  }

  const handleReject = async (id, comment) => {
    try {
      await transferApi.reject({ transferId: id, comment })
      toast.success('Transfer rejected')
      setDrawerItem(null)
      fetchTransfers()
    } catch (e) { toast.error(e.response?.data?.message || 'Rejection failed') }
  }

  const destinationBranches = allBranches.filter(b => b.id !== activeBranch?.id)
  const pendingCount = transfers.filter(t => ['PENDING', 'INITIATED'].includes(t.status)).length
  const canApproveItem = (t) => {
    if (isOwner) return ['PENDING', 'INITIATED'].includes(t.status)
    if (isInventory) return t.status === 'PENDING'
    return false
  }

  const renderCell = (col, t) => {
    switch (col.id) {
      case 'date':
        return <td key="date" className="px-3 py-3 text-outline text-xs whitespace-nowrap">
          {t.createdAt ? format(new Date(t.createdAt), 'dd MMM yy') : '—'}
        </td>
      case 'from':
        return <td key="from" className="px-3 py-3 text-on-surface text-xs font-medium">{t.fromBranch?.name || '—'}</td>
      case 'to':
        return <td key="to" className="px-3 py-3 text-on-surface text-xs font-medium">{t.toBranch?.name || '—'}</td>
      case 'items':
        return <td key="items" className="px-3 py-3 max-w-[180px]">
          {(t.items || []).slice(0, 2).map(i => (
            <p key={i.id} className="text-[11px] text-on-surface-variant truncate">
              {i.variant?.product?.name} {i.variant?.size}/{i.variant?.color} ×{i.quantity}
            </p>
          ))}
          {(t.items || []).length > 2 && (
            <p className="text-[10px] text-outline">+{t.items.length - 2} more</p>
          )}
        </td>
      case 'status':
        return <td key="status" className="px-3 py-3">
          <span className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border font-medium ${STATUS_STYLES[t.status] || ''}`}>
            <span className="material-symbols-outlined text-[12px]">{STATUS_ICONS[t.status]}</span>
            {t.status}
          </span>
        </td>
      case 'createdBy':
        return <td key="createdBy" className="px-3 py-3 text-on-surface-variant text-xs">
          {t.createdByUser ? `${t.createdByUser.firstName} ${t.createdByUser.lastName || ''}`.trim() : t.createdBy?.slice(0, 8) + '...' || '—'}
        </td>
      case 'approvedBy':
        return <td key="approvedBy" className="px-3 py-3 text-on-surface-variant text-xs">
          {t.approvedByUser ? `${t.approvedByUser.firstName} ${t.approvedByUser.lastName || ''}`.trim() : '—'}
        </td>
      case 'actions':
        return <td key="actions" className="px-3 py-3">
          <div className="flex items-center gap-1">
            <button onClick={() => setDrawerItem(t)}
              className="p-1.5 rounded hover:bg-primary/10 text-outline hover:text-primary transition-colors cursor-pointer"
              title="View detail">
              <span className="material-symbols-outlined text-sm">info</span>
            </button>
            {canApproveItem(t) && (
              <>
                <button onClick={() => handleApprove(t.id, '')}
                  className="px-2 py-1 rounded text-xs bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 hover:bg-emerald-400/20 cursor-pointer">
                  {isOwner ? 'Approve' : 'Initiate'}
                </button>
                <button onClick={() => { setDrawerItem(t) }}
                  className="px-2 py-1 rounded text-xs bg-red-400/10 text-red-400 border border-red-400/25 hover:bg-red-400/20 cursor-pointer">
                  Reject
                </button>
              </>
            )}
          </div>
        </td>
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

      {drawerItem && (
        <ApprovalDrawer
          item={drawerItem}
          type="transfer"
          onClose={() => setDrawerItem(null)}
          onApprove={handleApprove}
          onReject={handleReject}
          canApprove={canApproveItem(drawerItem)}
        >
          {/* Transfer items detail */}
          <div className="glass-card p-4 space-y-2">
            <p className="text-outline text-[10px] uppercase tracking-wider mb-2">
              Transfer: {drawerItem.fromBranch?.name} → {drawerItem.toBranch?.name}
            </p>
            {(drawerItem.items || []).map(i => (
              <div key={i.id} className="flex items-center justify-between bg-surface-container rounded-lg px-3 py-2 border border-outline-variant/15">
                <div>
                  <p className="text-on-surface text-xs font-semibold">{i.variant?.product?.name}</p>
                  <p className="text-outline text-[10px]">{i.variant?.size}/{i.variant?.color} · {i.variant?.barcode}</p>
                </div>
                <span className="text-primary font-bold text-sm">×{i.quantity}</span>
              </div>
            ))}
          </div>
        </ApprovalDrawer>
      )}

      <div className="space-y-5 animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title flex items-center gap-2">
              Stock Transfers
              <button type="button" onClick={() => setShowHelp(!showHelp)}
                className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
                <span className="material-symbols-outlined text-base">help_outline</span>
              </button>
            </h1>
            <p className="page-subtitle">Move inventory between branches</p>
          </div>
          {(tab === 'History' || tab === 'Approve') && (
            <button onClick={() => setShowColConfig(true)}
              className="btn-ghost p-2 cursor-pointer" title="Customize columns">
              <span className="material-symbols-outlined text-sm">view_column</span>
            </button>
          )}
        </div>

        {showHelp && (
          <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-primary mt-0.5">info</span>
              <div>
                <p className="text-on-surface text-sm font-semibold mb-2">Transfer Workflow</p>
                <ol className="text-on-surface-variant text-xs space-y-1 list-decimal list-inside">
                  <li><strong>INVENTORY</strong> creates a request → status: PENDING</li>
                  <li><strong>INVENTORY</strong> approves from source → status: INITIATED</li>
                  <li><strong>OWNER</strong> gives final approval → status: APPROVED (stock moves)</li>
                  <li>OWNER can skip step 2 and approve directly</li>
                  <li>Click any row info icon to see full detail with comments</li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
          {tabs.map(t => (
            <button key={t} type="button" onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer flex items-center gap-1.5
                ${tab === t ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
              {t}
              {t === 'Approve' && pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-yellow-400/20 text-yellow-400 text-[9px] font-bold">
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── CREATE ─── */}
        {tab === 'Create' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="glass-card overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-base">swap_horiz</span>
                <h3 className="text-on-surface font-semibold text-sm">New Transfer Request</h3>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className="label">From Branch</label>
                  <div className="input-field opacity-60 cursor-not-allowed text-on-surface-variant text-sm">
                    {activeBranch?.name || 'Current branch'}
                  </div>
                </div>
                <div>
                  <label className="label">To Branch *</label>
                  {branchesLoading ? (
                    <div className="input-field flex items-center gap-2 text-outline text-sm">
                      <div className="w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />Loading...
                    </div>
                  ) : (
                    <select className="select-field" value={form.toBranchId}
                      onChange={e => setForm(p => ({ ...p, toBranchId: e.target.value }))}>
                      <option value="">Select destination...</option>
                      {destinationBranches.map(b => (
                        <option key={b.id} value={b.id}>{b.name} {b.code ? `(${b.code})` : ''}</option>
                      ))}
                    </select>
                  )}
                </div>
                <div>
                  <label className="label">Product Variant *</label>
                  <select className="select-field" value={form.variantId}
                    onChange={e => setForm(p => ({ ...p, variantId: e.target.value }))}>
                    <option value="">Select variant...</option>
                    {variants.map(v => (
                      <option key={v.id} value={v.id}>
                        [{v.barcode}] {v.product?.name} — {v.size}/{v.color}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Quantity *</label>
                  <input type="number" min={1} className="input-field" placeholder="Enter quantity"
                    value={form.quantity} onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Note (optional)</label>
                  <textarea className="input-field text-xs resize-none" rows={2}
                    placeholder="Reason for transfer..."
                    value={form.comment} onChange={e => setForm(p => ({ ...p, comment: e.target.value }))} />
                </div>
                <button type="button" onClick={handleCreate}
                  disabled={submitting || !form.variantId || !form.quantity || !form.toBranchId}
                  className="btn-primary w-full justify-center py-2.5 cursor-pointer">
                  <span className="material-symbols-outlined text-sm">send</span>
                  {submitting ? 'Creating...' : 'Submit Transfer Request'}
                </button>
              </div>
            </div>

            {/* Branch Stock Discovery */}
            <div className="glass-card overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary text-base">search</span>
                <h3 className="text-on-surface font-semibold text-sm">Branch Stock Discovery</h3>
              </div>
              <div className="p-5 space-y-4">
                <p className="text-on-surface-variant text-xs">Search a product to see available stock per branch.</p>
                <div className="flex gap-2">
                  <input className="input-field flex-1" placeholder="Search by name or barcode..."
                    value={searchQ} onChange={e => setSearchQ(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleStockSearch()} />
                  <button type="button" onClick={handleStockSearch} disabled={searching}
                    className="btn-secondary px-4 cursor-pointer">
                    {searching
                      ? <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                      : <span className="material-symbols-outlined text-sm">search</span>}
                  </button>
                </div>
                {stockResults.length > 0 && (
                  <div className="space-y-3 max-h-72 overflow-y-auto">
                    {stockResults.map(item => (
                      <div key={item.variantId} className="bg-surface-container rounded-xl p-3 border border-outline-variant/15">
                        <div className="flex items-center gap-2 mb-2">
                          <p className="text-on-surface text-xs font-semibold">{item.name}</p>
                          <span className="text-outline text-[10px] font-mono">{item.barcode}</span>
                          <span className="badge badge-cyan text-[9px]">{item.size}</span>
                        </div>
                        {item.branchStocks.length === 0
                          ? <p className="text-outline text-[10px]">No branch stock data</p>
                          : item.branchStocks.map(bs => (
                            <div key={bs.branchId || bs.id} className="flex items-center justify-between text-[11px]">
                              <span className="text-on-surface-variant">{bs.branch?.name || bs.branchId}</span>
                              <span className={`font-bold ${bs.stockQty > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                {bs.stockQty} pcs
                              </span>
                            </div>
                          ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── HISTORY ─── */}
        {tab === 'History' && (
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
              <h3 className="text-on-surface font-semibold text-sm">Transfer History</h3>
              <button type="button" onClick={fetchTransfers} className="btn-ghost p-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-sm">refresh</span>
              </button>
            </div>
            {loading ? (
              <div className="p-12 text-center flex items-center justify-center gap-2 text-outline text-sm">
                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />Loading...
              </div>
            ) : transfers.length === 0 ? (
              <div className="p-12 text-center text-outline text-sm">No transfers found</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      {visibleColumns.map(col => (
                        <th key={col.id} className="px-3 py-3 text-left text-outline text-xs font-semibold">{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {transfers.map(t => (
                      <tr key={t.id} className="cursor-pointer hover:bg-white/2"
                          onClick={() => setDrawerItem(t)}>
                        {visibleColumns.map(col => renderCell(col, t))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── APPROVE ─── */}
        {tab === 'Approve' && (
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
              <div>
                <h3 className="text-on-surface font-semibold text-sm">Pending Approvals</h3>
                <p className="text-outline text-xs mt-0.5">
                  {isOwner
                    ? 'As OWNER: Approve PENDING (directly) or INITIATED (final stock move)'
                    : 'As INVENTORY: Approve PENDING requests from source branch → INITIATED'}
                </p>
              </div>
              <button type="button" onClick={fetchTransfers} className="btn-ghost p-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-sm">refresh</span>
              </button>
            </div>
            {loading ? (
              <div className="p-12 text-center flex items-center justify-center gap-2 text-outline text-sm">
                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />Loading...
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/10">
                {transfers.filter(t => canApproveItem(t)).length === 0 ? (
                  <div className="p-12 text-center">
                    <span className="material-symbols-outlined text-4xl text-outline/20 block mb-2">check_circle</span>
                    <p className="text-outline text-sm">No pending transfers to action</p>
                  </div>
                ) : (
                  transfers.filter(t => canApproveItem(t)).map(t => (
                    <div key={t.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <span className="text-on-surface font-semibold text-sm">
                            {t.fromBranch?.name} → {t.toBranch?.name}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-semibold ${STATUS_STYLES[t.status]}`}>
                            <span className="material-symbols-outlined text-[11px]">{STATUS_ICONS[t.status]}</span>
                            {t.status}
                          </span>
                          <span className="text-outline text-xs">
                            {t.createdAt ? format(new Date(t.createdAt), 'dd MMM yy HH:mm') : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {t.items?.map(item => (
                            <span key={item.id} className="text-[11px] bg-surface-container px-2 py-1 rounded-lg text-on-surface-variant border border-outline-variant/15">
                              {item.variant?.product?.name} {item.variant?.size}/{item.variant?.color} ×{item.quantity}
                            </span>
                          ))}
                        </div>
                        {t.comment && (
                          <p className="text-outline text-[11px] italic">Note: {t.comment}</p>
                        )}
                        {t.createdByUser && (
                          <p className="text-outline text-[10px]">
                            Requested by {t.createdByUser.firstName} {t.createdByUser.lastName || ''}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button type="button" onClick={() => setDrawerItem(t)}
                          className="p-2 rounded-lg text-outline hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          title="View detail & comment">
                          <span className="material-symbols-outlined text-sm">chat_bubble</span>
                        </button>
                        <button type="button" onClick={() => handleApprove(t.id, '')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 hover:bg-emerald-400/20 transition-colors cursor-pointer">
                          {isOwner ? 'Approve ✓' : 'Initiate →'}
                        </button>
                        <button type="button" onClick={() => setDrawerItem(t)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-400/10 text-red-400 border border-red-400/25 hover:bg-red-400/20 transition-colors cursor-pointer">
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
