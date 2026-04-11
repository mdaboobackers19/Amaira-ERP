// ✅ OPTIMIZED: ReturnPage.jsx
// Changes:
//   1. Reads sales from shared 'sales' cache — same data SalesPage uses, zero extra fetch
//   2. No loading state if sales already cached (instant search)
//   3. Skeleton on first load, nothing on subsequent visits

import { useState, useMemo, useCallback } from 'react'
import { saleApi, returnApi } from '../../services/api'
import { useApiCache } from '../../hooks/useApiCache'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useDebounce } from '../../hooks/useDebounce'
import { SkeletonTable, ErrorState } from '../../components/ui/Skeleton'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const RETURN_REASONS = [
  'Defective product','Wrong size','Wrong color',
  'Customer changed mind','Damaged in transit','Quality issue','Other',
]

export default function ReturnPage() {
  // ✅ Reads from shared cache — instant if SalesPage was visited first
  const { data: sales = [], loading, error, refresh } =
    useApiCache('sales', () => saleApi.getAll(), { ttl: 2 * 60_000 })

  const [search,       setSearch]       = useState('')
  const [selectedSale, setSelectedSale] = useState(null)
  const [returnItems,  setReturnItems]  = useState([])
  const [reason,       setReason]       = useState('')
  const [submitting,   setSubmitting]   = useState(false)
  const [done,         setDone]         = useState(null)

  const debouncedSearch = useDebounce(search, 150)

  const filtered = useMemo(() => {
    if (!debouncedSearch.trim()) return sales
    const q = debouncedSearch.toLowerCase()
    return sales.filter(s =>
      s.invoiceNo?.toLowerCase().includes(q) ||
      s.customerName?.toLowerCase().includes(q) ||
      s.mobileNumber?.includes(q)
    )
  }, [sales, debouncedSearch])

  useEscapeKey(useCallback(() => {
    if (selectedSale) { setSelectedSale(null); setReturnItems([]); setReason('') }
    else if (search)  setSearch('')
  }, [selectedSale, search]))

  const handleSelectSale = (sale) => {
    setSelectedSale(sale)
    setDone(null)
    setReason('')
    setReturnItems(
      (sale.items || [])
        .map(item => ({
          saleItemId:      item.id,
          quantity:        0,
          maxQty:          item.quantity - (item.returnedQty || 0),
          name:            item.variant?.product?.name || 'Item',
          size:            item.variant?.size  || '',
          color:           item.variant?.color || '',
          price:           item.finalAmount / item.quantity,
          gstPercent:      item.gstPercent,
          originalQty:     item.quantity,
          alreadyReturned: item.returnedQty || 0,
        }))
        .filter(i => i.maxQty > 0)
    )
  }

  const updateQty = (id, val) =>
    setReturnItems(p => p.map(i =>
      i.saleItemId === id
        ? { ...i, quantity: Math.min(Math.max(0, parseInt(val) || 0), i.maxQty) }
        : i
    ))

  const selectedItems = returnItems.filter(i => i.quantity > 0)
  const totalRefund   = selectedItems.reduce((s, i) => s + i.price * i.quantity, 0)

  const handleSubmit = async () => {
    if (!selectedItems.length) { toast.error('Select at least one item'); return }
    if (!reason)               { toast.error('Select a return reason');   return }
    setSubmitting(true)
    try {
      await returnApi.create({
        saleId: selectedSale.id, reason,
        items:  selectedItems.map(i => ({ saleItemId: i.saleItemId, quantity: i.quantity })),
      })
      toast.success('Return processed!')
      setDone({ items: selectedItems, refund: totalRefund })
    } catch (e) { toast.error(e.response?.data?.message || 'Return failed') }
    finally { setSubmitting(false) }
  }

  const resetFlow = () => {
    setSelectedSale(null); setReturnItems([]); setReason(''); setDone(null); setSearch('')
  }

  if (error && !loading && sales.length === 0) return <ErrorState message={error} onRetry={refresh} />

  return (
    <div className="flex flex-col h-full space-y-5 animate-fade-in">
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="page-title">Customer Returns</h1>
          <p className="page-subtitle">Process customer product returns and refunds</p>
        </div>
        {selectedSale && (
          <button onClick={resetFlow} className="btn-secondary gap-2 cursor-pointer">
            <span className="material-symbols-outlined text-sm">arrow_back</span>New Return
          </button>
        )}
      </div>

      {/* Success state */}
      {done && (
        <div className="glass-card p-8 text-center space-y-4 animate-slide-up border border-emerald-400/20 flex-shrink-0">
          <div className="w-16 h-16 rounded-full bg-emerald-400/10 border border-emerald-400/30 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-emerald-400 text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          </div>
          <div>
            <h2 className="text-on-surface font-bold text-lg">Return Processed!</h2>
            <p className="text-on-surface-variant text-sm mt-1">
              {done.items.length} item(s) · Refund: <span className="text-primary font-bold">₹{done.refund.toFixed(2)}</span>
            </p>
          </div>
          <button onClick={resetFlow} className="btn-primary cursor-pointer">
            <span className="material-symbols-outlined text-sm">assignment_return</span>
            Process Another Return
          </button>
        </div>
      )}

      {!done && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start flex-1 min-h-0">

          {/* LEFT — Sale search */}
          <div className="glass-card overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex-shrink-0">
              <h3 className="text-on-surface font-semibold text-sm">
                {selectedSale ? `Selected: ${selectedSale.invoiceNo}` : 'Step 1 — Find Sale'}
              </h3>
            </div>
            <div className="p-4 border-b border-outline-variant/10 flex-shrink-0">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
                <input className="input-field pl-9 py-2 text-xs" placeholder="Invoice, customer, mobile..."
                  value={search} onChange={e => setSearch(e.target.value)} />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer">
                    <span className="material-symbols-outlined text-sm">close</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto" style={{ maxHeight: '360px' }}>
              {loading ? (
                <table className="w-full"><SkeletonTable cols={2} rows={6} /></table>
              ) : filtered.length === 0 ? (
                <div className="p-8 text-center text-outline text-sm">
                  {search ? 'No matching sales' : 'No sales available'}
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/8">
                  {filtered.map(sale => {
                    const hasReturnable = (sale.items||[]).some(i => i.quantity - (i.returnedQty||0) > 0)
                    return (
                      <button key={sale.id} type="button"
                        onClick={() => hasReturnable && handleSelectSale(sale)}
                        disabled={!hasReturnable}
                        className={`w-full text-left px-4 py-3 transition-colors
                          ${selectedSale?.id === sale.id ? 'bg-primary/10 border-l-2 border-primary' : ''}
                          ${hasReturnable ? 'hover:bg-surface-container cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}>
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-on-surface text-xs font-semibold">{sale.invoiceNo}</p>
                            <p className="text-on-surface-variant text-[10px] mt-0.5">
                              {sale.customerName} · {sale.mobileNumber}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-primary text-xs font-bold">₹{sale.totalAmount?.toFixed(2)}</p>
                            <p className="text-outline text-[10px]">
                              {sale.createdAt ? format(new Date(sale.createdAt), 'dd MMM yy') : ''}
                            </p>
                          </div>
                        </div>
                        {!hasReturnable && <p className="text-yellow-400 text-[10px] mt-1">All items returned</p>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT — Return form */}
          <div className="glass-card overflow-hidden flex flex-col" style={{ maxHeight: '520px' }}>
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2 flex-shrink-0">
              <span className="material-symbols-outlined text-secondary text-base">assignment_return</span>
              <h3 className="text-on-surface font-semibold text-sm">Step 2 — Select Items</h3>
            </div>

            {!selectedSale ? (
              <div className="p-12 text-center space-y-3 flex-1">
                <span className="material-symbols-outlined text-5xl text-outline/20 block">assignment_return</span>
                <p className="text-outline text-sm">Select a sale from the left</p>
              </div>
            ) : returnItems.length === 0 ? (
              <div className="p-12 text-center text-outline text-sm flex-1">No items available for return</div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-outline-variant/8">
                  {returnItems.map(item => (
                    <div key={item.saleItemId} className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-on-surface text-xs font-semibold">{item.name}</p>
                          <p className="text-on-surface-variant text-[10px] mt-0.5">{item.size}/{item.color}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                            <span className="text-outline">Sold: {item.originalQty}</span>
                            {item.alreadyReturned > 0 && <span className="text-outline">· Returned: {item.alreadyReturned}</span>}
                            <span className="text-emerald-400 font-medium">· Available: {item.maxQty}</span>
                          </div>
                        </div>
                        <p className="text-primary text-xs font-bold flex-shrink-0">₹{item.price.toFixed(2)}/pc</p>
                      </div>
                      <div className="flex items-center gap-3 mt-3">
                        <span className="text-on-surface-variant text-xs">Return qty:</span>
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => updateQty(item.saleItemId, item.quantity - 1)}
                            className="w-7 h-7 rounded-lg bg-surface-container hover:bg-surface-container-high text-sm font-bold text-on-surface flex items-center justify-center cursor-pointer">−</button>
                          <input type="number" min={0} max={item.maxQty} value={item.quantity}
                            onChange={e => updateQty(item.saleItemId, e.target.value)}
                            className="input-field w-16 text-center py-1 text-sm font-bold" />
                          <button type="button" onClick={() => updateQty(item.saleItemId, item.quantity + 1)}
                            className="w-7 h-7 rounded-lg bg-surface-container hover:bg-surface-container-high text-sm font-bold text-on-surface flex items-center justify-center cursor-pointer">+</button>
                          <button type="button" onClick={() => updateQty(item.saleItemId, item.maxQty)}
                            className="text-[10px] text-primary hover:underline cursor-pointer">Max</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer — always visible */}
                <div className="flex-shrink-0 border-t border-outline-variant/10 p-4 space-y-3 bg-surface-container/20">
                  <div>
                    <label className="label">Return Reason *</label>
                    <select className="select-field" value={reason} onChange={e => setReason(e.target.value)}>
                      <option value="">Select reason…</option>
                      {RETURN_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                  {selectedItems.length > 0 && (
                    <div className="flex justify-between font-bold text-sm bg-emerald-400/5 border border-emerald-400/20 rounded-xl px-4 py-3">
                      <span className="text-on-surface">Total Refund</span>
                      <span className="text-primary">₹{totalRefund.toFixed(2)}</span>
                    </div>
                  )}
                  <button onClick={handleSubmit}
                    disabled={submitting || !selectedItems.length || !reason}
                    className="btn-primary w-full justify-center py-3 cursor-pointer disabled:opacity-50">
                    {submitting
                      ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                      : <><span className="material-symbols-outlined text-sm">assignment_return</span>
                          {selectedItems.length > 0 ? `Process Return · ₹${totalRefund.toFixed(2)}` : 'Process Return'}</>}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
