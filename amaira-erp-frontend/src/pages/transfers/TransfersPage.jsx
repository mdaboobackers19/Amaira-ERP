// ✅ FIXED: TransfersPage.jsx
// Phase 2 fix: Cannot read properties of null (reading 'filter')
//
// Root cause: useApiCache() returns `data = null` on first render before the
// fetch resolves. The destructuring `const { data: transfers = [] }` sets the
// DEFAULT only when data is `undefined` — but useApiCache initialises data as
// `null` (from getEntry().data which starts as null).
// So `null || []` was needed everywhere, NOT just `?? []`.
//
// ALL fixes applied:
//   1. Explicit safe coerce: const safeTransfers = Array.isArray(data) ? data : []
//   2. useMemo depends on safeTransfers (never null)
//   3. pendingCount uses safeTransfers
//   4. API fetch wrapper normalises response to []

import { useState, useMemo, useCallback } from 'react'
import { transferApi, variantApi } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useApiCache, prependToCache } from '../../hooks/useApiCache'
import { useDebounce } from '../../hooks/useDebounce'
import { SkeletonTable, ErrorState, EmptyState } from '../../components/ui/Skeleton'
import api from '../../services/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const STATUS_STYLES = {
  PENDING:   'bg-yellow-400/15 text-yellow-400 border-yellow-400/30',
  INITIATED: 'bg-blue-400/15 text-blue-400 border-blue-400/30',
  APPROVED:  'bg-emerald-400/15 text-emerald-400 border-emerald-400/30',
  REJECTED:  'bg-red-400/15 text-red-400 border-red-400/30',
}

// ✅ FIX: normalise API response — always returns [] not null/undefined
const fetchTransfers = () =>
  transferApi.getAll().then(r => {
    const raw = r?.data
    return Array.isArray(raw) ? raw : (Array.isArray(raw?.transfers) ? raw.transfers : [])
  })

const fetchVariants = () =>
  variantApi.getAll().then(r => Array.isArray(r?.data) ? r.data : [])

const fetchBranches = () =>
  api.get('/branch/all').then(r => Array.isArray(r?.data) ? r.data : [])

export default function TransfersPage() {
  const { isOwner, activeBranch, user } = useAuth()
  const isInventory = user?.role === 'INVENTORY'
  const tabs = ['Create', 'History', ...((isOwner || isInventory) ? ['Approve'] : [])]

  const [tab,        setTab]        = useState('Create')
  const [form,       setForm]       = useState({ variantId: '', quantity: '', toBranchId: '', comment: '' })
  const [submitting, setSubmitting] = useState(false)
  const [search,     setSearch]     = useState('')

  const debouncedSearch = useDebounce(search, 150)

  const { data: rawTransfers, loading: txLoading, error: txError, refresh: refreshTx } =
    useApiCache('transfers', fetchTransfers, { ttl: 60_000 })

  const { data: rawVariants,  loading: varLoading } =
    useApiCache('variants', fetchVariants, { ttl: 5 * 60_000 })

  const { data: rawBranches,  loading: branchLoading } =
    useApiCache('branches', fetchBranches, { ttl: 10 * 60_000 })

  // ✅ FIX: Always coerce to array — never trust raw cache data to be non-null
  const transfers = useMemo(() => Array.isArray(rawTransfers) ? rawTransfers : [], [rawTransfers])
  const variants  = useMemo(() => Array.isArray(rawVariants)  ? rawVariants  : [], [rawVariants])
  const allBranches = useMemo(() => Array.isArray(rawBranches) ? rawBranches : [], [rawBranches])

  // ✅ FIX: useMemo now uses `transfers` (guaranteed array), not `rawTransfers`
  const pendingCount = useMemo(() =>
    transfers.filter(t => ['PENDING', 'INITIATED'].includes(t.status)).length,
  [transfers])

  const destinationBranches = useMemo(() =>
    allBranches.filter(b => b.id !== activeBranch?.id),
  [allBranches, activeBranch])

  const filtered = useMemo(() => {
    if (!debouncedSearch) return transfers
    const q = debouncedSearch.toLowerCase()
    return transfers.filter(t =>
      t.fromBranch?.name?.toLowerCase().includes(q) ||
      t.toBranch?.name?.toLowerCase().includes(q) ||
      t.status?.toLowerCase().includes(q)
    )
  }, [transfers, debouncedSearch])

  const pendingTransfers = useMemo(() =>
    transfers.filter(t => ['PENDING', 'INITIATED'].includes(t.status)),
  [transfers])

  const handleCreate = async () => {
    if (!form.variantId || !form.quantity || !form.toBranchId) {
      toast.error('All fields are required'); return
    }
    setSubmitting(true)
    try {
      const r = await transferApi.create({
        toBranchId: form.toBranchId,
        items:      [{ variantId: form.variantId, quantity: Number(form.quantity) }],
        comment:    form.comment || undefined,
      })
      // ✅ Prepend to cache — SalesPage list updates instantly
      const newTransfer = r?.data?.transfer || r?.data
      if (newTransfer) prependToCache('transfers', newTransfer)
      toast.success('Transfer request created')
      setForm({ variantId: '', quantity: '', toBranchId: '', comment: '' })
      setTab('History')
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to create transfer')
    } finally {
      setSubmitting(false)
    }
  }

  const handleApprove = useCallback(async (id) => {
    try {
      await transferApi.approve({ transferId: id })
      toast.success('Transfer approved')
      refreshTx()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Approval failed')
    }
  }, [refreshTx])

  const handleReject = useCallback(async (id) => {
    try {
      await transferApi.reject({ transferId: id })
      toast.success('Transfer rejected')
      refreshTx()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Rejection failed')
    }
  }, [refreshTx])

  // Show skeleton only on true first load (no cached data yet)
  const showSkeleton = txLoading && transfers.length === 0

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Stock Transfers</h1>
          <p className="page-subtitle">Move inventory between branches</p>
        </div>
        {(tab === 'History' || tab === 'Approve') && (
          <button onClick={refreshTx} disabled={txLoading}
            className="btn-ghost p-2 cursor-pointer" title="Refresh">
            <span className={`material-symbols-outlined text-sm ${txLoading ? 'animate-spin' : ''}`}>refresh</span>
          </button>
        )}
      </div>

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
        <div className="glass-card max-w-lg overflow-hidden">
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
              {branchLoading ? (
                <div className="input-field text-outline text-sm">
                  <div className="w-24 h-3 bg-surface-container-high rounded animate-pulse" />
                </div>
              ) : (
                <select className="select-field" value={form.toBranchId}
                  onChange={e => setForm(p => ({ ...p, toBranchId: e.target.value }))}>
                  <option value="">Select destination...</option>
                  {destinationBranches.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="label">Product Variant *</label>
              {varLoading ? (
                <div className="input-field text-outline text-sm">
                  <div className="w-32 h-3 bg-surface-container-high rounded animate-pulse" />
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
              className="btn-primary w-full justify-center py-2.5 cursor-pointer disabled:opacity-50">
              {submitting
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <><span className="material-symbols-outlined text-sm">send</span>Submit Transfer Request</>}
            </button>
          </div>
        </div>
      )}

      {/* ── HISTORY ─── */}
      {tab === 'History' && (
        <div className="space-y-4">
          <div className="relative max-w-xs">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
            <input className="input-field pl-9 py-2 text-xs" placeholder="Search branch, status..."
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          {txError && <ErrorState message={txError} onRetry={refreshTx} />}

          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
              <h3 className="text-on-surface font-semibold text-sm">
                Transfer History
                {!showSkeleton && <span className="ml-2 text-outline font-normal text-xs">({filtered.length})</span>}
              </h3>
              {txLoading && transfers.length > 0 && (
                <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
              )}
            </div>

            {showSkeleton ? (
              <table className="table"><SkeletonTable cols={6} rows={5} /></table>
            ) : filtered.length === 0 ? (
              <EmptyState icon="swap_horiz"
                title={search ? 'No matching transfers' : 'No transfers yet'}
                description={search ? 'Try a different search term' : 'Create your first transfer request'} />
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>From</th><th>To</th><th>Items</th>
                      <th>Status</th><th>Date</th>
                      {(isOwner || isInventory) && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(t => (
                      <tr key={t.id}>
                        <td className="text-on-surface text-xs font-medium">{t.fromBranch?.name || '—'}</td>
                        <td className="text-on-surface text-xs font-medium">{t.toBranch?.name || '—'}</td>
                        <td className="text-on-surface-variant text-xs">{(t.items || []).length} item(s)</td>
                        <td>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${STATUS_STYLES[t.status] || 'bg-surface-container text-outline border-outline-variant/20'}`}>
                            {t.status || '—'}
                          </span>
                        </td>
                        <td className="text-outline text-xs">
                          {t.createdAt ? format(new Date(t.createdAt), 'dd MMM yy') : '—'}
                        </td>
                        {(isOwner || isInventory) && (
                          <td>
                            {['PENDING', 'INITIATED'].includes(t.status) && (
                              <div className="flex gap-1">
                                <button onClick={() => handleApprove(t.id)}
                                  className="px-2 py-1 rounded text-xs bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 hover:bg-emerald-400/20 cursor-pointer">
                                  {isOwner ? 'Approve' : 'Initiate'}
                                </button>
                                <button onClick={() => handleReject(t.id)}
                                  className="px-2 py-1 rounded text-xs bg-red-400/10 text-red-400 border border-red-400/25 hover:bg-red-400/20 cursor-pointer">
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── APPROVE ─── */}
      {tab === 'Approve' && (
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
            <h3 className="text-on-surface font-semibold text-sm">
              Pending Approvals
              {pendingCount > 0 && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-yellow-400/15 text-yellow-400 text-[10px] font-bold">
                  {pendingCount}
                </span>
              )}
            </h3>
            <button onClick={refreshTx} disabled={txLoading}
              className="btn-ghost p-1.5 cursor-pointer">
              <span className={`material-symbols-outlined text-sm ${txLoading ? 'animate-spin' : ''}`}>refresh</span>
            </button>
          </div>

          {showSkeleton ? (
            <table className="table"><SkeletonTable cols={5} rows={4} /></table>
          ) : pendingTransfers.length === 0 ? (
            <EmptyState icon="check_circle" title="No pending transfers"
              description="All transfer requests have been processed" />
          ) : (
            <div className="divide-y divide-outline-variant/8">
              {pendingTransfers.map(t => (
                <div key={t.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                      <span className="text-on-surface font-semibold text-sm">
                        {t.fromBranch?.name} → {t.toBranch?.name}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${STATUS_STYLES[t.status] || ''}`}>
                        {t.status}
                      </span>
                      <span className="text-outline text-xs">
                        {t.createdAt ? format(new Date(t.createdAt), 'dd MMM yy HH:mm') : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(t.items || []).map((item, idx) => (
                        <span key={idx} className="text-[11px] bg-surface-container px-2 py-1 rounded-lg text-on-surface-variant border border-outline-variant/15">
                          {item.variant?.product?.name} {item.variant?.size}/{item.variant?.color} ×{item.quantity}
                        </span>
                      ))}
                    </div>
                    {t.comment && <p className="text-outline text-[11px] mt-1 italic">Note: {t.comment}</p>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button onClick={() => handleApprove(t.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-400/10 text-emerald-400 border border-emerald-400/25 hover:bg-emerald-400/20 cursor-pointer">
                      {isOwner ? 'Approve ✓' : 'Initiate →'}
                    </button>
                    <button onClick={() => handleReject(t.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-400/10 text-red-400 border border-red-400/25 hover:bg-red-400/20 cursor-pointer">
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
