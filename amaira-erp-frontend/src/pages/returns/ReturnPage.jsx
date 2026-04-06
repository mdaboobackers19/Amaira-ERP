// ✅ FIXED: ReturnPage.jsx
// Root cause of "Submit button not visible":
//   The right panel used `flex flex-col h-full` but its parent glass-card
//   has `overflow-hidden` with no defined height — h-full resolves to 0px.
//   The inner Reason+Button section sits outside the visible area.
//
// Fix:
//   1. Right panel container uses `min-h-0 flex flex-col` with explicit max-height
//   2. Items list: `flex-1 overflow-y-auto min-h-0` — scrollable
//   3. Footer (reason + button): `flex-shrink-0` — always pinned at bottom
//   4. Overall grid: `items-start` so panels don't stretch past content
//
// LAYOUT DIAGRAM:
//   ┌─────────────────────────────────┐
//   │ HEADER (Step 2 - Select Items)  │  fixed
//   ├─────────────────────────────────┤
//   │                                 │
//   │  ITEMS LIST (scrollable)        │  flex-1 overflow-y-auto
//   │  qty steppers per item          │
//   │                                 │
//   ├─────────────────────────────────┤
//   │  FOOTER (always visible)        │  flex-shrink-0
//   │  • Reason select                │
//   │  • Refund summary               │
//   │  • [Process Return] button ✅   │
//   └─────────────────────────────────┘

import { useState, useEffect, useCallback } from 'react'
import { saleApi, returnApi } from '../../services/api'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const RETURN_REASONS = [
  'Defective product','Wrong size','Wrong color',
  'Customer changed mind','Damaged in transit','Quality issue','Other',
]

export default function ReturnPage() {
  const [search,       setSearch]       = useState('')
  const [sales,        setSales]        = useState([])
  const [filtered,     setFiltered]     = useState([])
  const [selectedSale, setSelectedSale] = useState(null)
  const [returnItems,  setReturnItems]  = useState([])
  const [reason,       setReason]       = useState('')
  const [loading,      setLoading]      = useState(false)
  const [submitting,   setSubmitting]   = useState(false)
  const [showHelp,     setShowHelp]     = useState(false)
  const [done,         setDone]         = useState(null)

  // ESC from any state: deselect sale → clear search
  useEscapeKey(useCallback(() => {
    if (selectedSale) { setSelectedSale(null); setReturnItems([]); setReason('') }
    else if (search)  { setSearch('') }
    else              { setShowHelp(false) }
  }, [selectedSale, search]))

  useEffect(() => {
    setLoading(true)
    saleApi.getAll()
      .then(r => { setSales(r.data || []); setFiltered(r.data || []) })
      .catch(() => toast.error('Failed to load sales'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!search.trim()) { setFiltered(sales); return }
    const q = search.toLowerCase()
    setFiltered(sales.filter(s =>
      s.invoiceNo?.toLowerCase().includes(q) ||
      s.customerName?.toLowerCase().includes(q) ||
      s.mobileNumber?.includes(q)
    ))
  }, [search, sales])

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
          barcode:         item.variant?.barcode || '',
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
        saleId: selectedSale.id,
        reason,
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

  return (
    <div className="flex flex-col h-full space-y-5 animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="page-title flex items-center gap-2">
            Customer Returns
            <button onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">Process customer product returns and refunds</p>
        </div>
        {selectedSale && (
          <button onClick={resetFlow} className="btn-secondary gap-2 cursor-pointer">
            <span className="material-symbols-outlined text-sm">arrow_back</span>
            New Return
          </button>
        )}
      </div>

      {/* Help */}
      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up flex-shrink-0">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <div>
              <p className="text-on-surface text-sm font-semibold mb-2">How Returns Work</p>
              <ol className="text-on-surface-variant text-xs space-y-1 list-decimal list-inside">
                <li>Search for the original sale by invoice, customer name, or mobile</li>
                <li>Select the sale and choose items to return</li>
                <li>Enter return quantity — cannot exceed original sold quantity</li>
                <li>Select a reason and click Process Return</li>
                <li>Stock is automatically added back · Refund processed manually</li>
              </ol>
              <p className="text-outline text-[10px] mt-2">Tip: Press ESC to deselect the current sale</p>
            </div>
          </div>
        </div>
      )}

      {/* Success state */}
      {done && (
        <div className="glass-card p-8 text-center space-y-4 animate-slide-up border border-emerald-400/20 flex-shrink-0">
          <div className="w-16 h-16 rounded-full bg-emerald-400/10 border border-emerald-400/30 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-emerald-400 text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>
              check_circle
            </span>
          </div>
          <div>
            <h2 className="text-on-surface font-bold text-lg">Return Processed!</h2>
            <p className="text-on-surface-variant text-sm mt-1">
              {done.items.length} item{done.items.length !== 1 ? 's' : ''} returned · Refund:
              <span className="text-primary font-bold ml-1">₹{done.refund.toFixed(2)}</span>
            </p>
          </div>
          <div className="bg-surface-container rounded-xl p-4 text-left space-y-2 max-w-xs mx-auto">
            <p className="text-outline text-[10px] uppercase tracking-wider">Items Returned</p>
            {done.items.map(i => (
              <div key={i.saleItemId} className="flex justify-between text-xs">
                <span className="text-on-surface-variant">{i.name} ×{i.quantity}</span>
                <span className="text-primary">₹{(i.price * i.quantity).toFixed(2)}</span>
              </div>
            ))}
            <div className="border-t border-outline-variant/15 pt-2 flex justify-between text-sm font-bold">
              <span className="text-on-surface">Total Refund</span>
              <span className="text-primary">₹{done.refund.toFixed(2)}</span>
            </div>
          </div>
          <button onClick={resetFlow} className="btn-primary cursor-pointer">
            <span className="material-symbols-outlined text-sm">assignment_return</span>
            Process Another Return
          </button>
        </div>
      )}

      {/* Main flow — grid of left (search) + right (items) */}
      {!done && (
        // ✅ FIX: items-start prevents panels stretching beyond their content
        // On small screens, stacks vertically. On lg+, side-by-side.
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start flex-1 min-h-0">

          {/* LEFT — Sale search */}
          <div className="glass-card overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2 flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-base">receipt_long</span>
              <h3 className="text-on-surface font-semibold text-sm">
                {selectedSale ? `Selected: ${selectedSale.invoiceNo}` : 'Step 1 — Find Sale'}
              </h3>
            </div>

            {/* Search input */}
            <div className="p-4 border-b border-outline-variant/10 flex-shrink-0">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
                <input
                  className="input-field pl-9 py-2 text-xs"
                  placeholder="Search by invoice, customer name, or mobile…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer">
                    <span className="material-symbols-outlined text-sm">close</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sales list — scrollable */}
            <div className="overflow-y-auto" style={{ maxHeight: '420px' }}>
              {loading ? (
                <div className="p-8 text-center">
                  <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-2" />
                  <p className="text-outline text-xs">Loading sales…</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="p-8 text-center text-outline text-sm">
                  {search ? 'No matching sales found' : 'No sales available'}
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/8">
                  {filtered.map(sale => {
                    const hasReturnable = (sale.items || []).some(i => i.quantity - (i.returnedQty || 0) > 0)
                    return (
                      <button
                        key={sale.id}
                        type="button"
                        onClick={() => hasReturnable && handleSelectSale(sale)}
                        disabled={!hasReturnable}
                        className={`
                          w-full text-left px-4 py-3 transition-colors
                          ${selectedSale?.id === sale.id ? 'bg-primary/10 border-l-2 border-primary' : ''}
                          ${hasReturnable ? 'hover:bg-surface-container cursor-pointer' : 'opacity-40 cursor-not-allowed'}
                        `}
                      >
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
                        {!hasReturnable && (
                          <p className="text-yellow-400 text-[10px] mt-1">All items already returned</p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Selected sale details */}
            {selectedSale && (
              <div className="border-t border-outline-variant/10 p-4 bg-primary/5 flex-shrink-0">
                <p className="text-outline text-[10px] uppercase tracking-wider mb-2">Selected Sale</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { label: 'Invoice',    value: selectedSale.invoiceNo },
                    { label: 'Customer',   value: selectedSale.customerName },
                    { label: 'Date',       value: selectedSale.createdAt ? format(new Date(selectedSale.createdAt),'dd MMM yyyy') : '' },
                    { label: 'Sale Total', value: `₹${selectedSale.totalAmount?.toFixed(2)}` },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p className="text-outline text-[10px]">{label}</p>
                      <p className="text-on-surface font-medium mt-0.5">{value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT — Return items form
              ✅ FIX: Uses flex flex-col with explicit max-height so footer is always visible
          */}
          <div className="glass-card overflow-hidden flex flex-col" style={{ maxHeight: '600px' }}>
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-2 flex-shrink-0">
              <span className="material-symbols-outlined text-secondary text-base">assignment_return</span>
              <h3 className="text-on-surface font-semibold text-sm">Step 2 — Select Return Items</h3>
            </div>

            {!selectedSale ? (
              <div className="p-12 text-center space-y-3 flex-1">
                <span className="material-symbols-outlined text-5xl text-outline/20 block">assignment_return</span>
                <p className="text-outline text-sm">Select a sale from the left to continue</p>
              </div>
            ) : returnItems.length === 0 ? (
              <div className="p-12 text-center text-outline text-sm flex-1">
                No items available for return in this sale
              </div>
            ) : (
              <>
                {/* ✅ Items list — flex-1 + overflow-y-auto = scrolls independently */}
                <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-outline-variant/8">
                  {returnItems.map(item => (
                    <div key={item.saleItemId} className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-on-surface text-xs font-semibold">{item.name}</p>
                          <p className="text-on-surface-variant text-[10px] mt-0.5">
                            {item.size}/{item.color}
                            {item.barcode && <span className="font-mono ml-2 text-outline">{item.barcode}</span>}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                            <span className="text-outline">Sold: {item.originalQty}</span>
                            {item.alreadyReturned > 0 && <span className="text-outline">· Returned: {item.alreadyReturned}</span>}
                            <span className="text-emerald-400 font-medium">· Available: {item.maxQty}</span>
                          </div>
                        </div>
                        <p className="text-primary text-xs font-bold flex-shrink-0">₹{item.price.toFixed(2)}/pc</p>
                      </div>

                      {/* Qty stepper */}
                      <div className="flex items-center gap-3 mt-3 flex-wrap">
                        <span className="text-on-surface-variant text-xs">Return qty:</span>
                        <div className="flex items-center gap-2">
                          <button type="button"
                            onClick={() => updateQty(item.saleItemId, item.quantity - 1)}
                            className="w-7 h-7 rounded-lg bg-surface-container hover:bg-surface-container-high text-sm font-bold text-on-surface transition-colors flex items-center justify-center cursor-pointer">
                            −
                          </button>
                          <input type="number" min={0} max={item.maxQty}
                            value={item.quantity}
                            onChange={e => updateQty(item.saleItemId, e.target.value)}
                            className="input-field w-16 text-center py-1 text-sm font-bold" />
                          <button type="button"
                            onClick={() => updateQty(item.saleItemId, item.quantity + 1)}
                            className="w-7 h-7 rounded-lg bg-surface-container hover:bg-surface-container-high text-sm font-bold text-on-surface transition-colors flex items-center justify-center cursor-pointer">
                            +
                          </button>
                          <button type="button"
                            onClick={() => updateQty(item.saleItemId, item.maxQty)}
                            className="text-[10px] text-primary hover:underline cursor-pointer">
                            Max ({item.maxQty})
                          </button>
                        </div>
                        {item.quantity > 0 && (
                          <span className="text-primary text-xs font-semibold ml-auto">
                            = ₹{(item.price * item.quantity).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* ✅ FIX: FOOTER — flex-shrink-0 ensures it's ALWAYS visible */}
                <div className="flex-shrink-0 border-t border-outline-variant/10 p-4 space-y-3 bg-surface-container/20">
                  {/* Reason */}
                  <div>
                    <label className="label">Return Reason *</label>
                    <select className="select-field" value={reason} onChange={e => setReason(e.target.value)}>
                      <option value="">Select reason…</option>
                      {RETURN_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>

                  {/* Refund summary */}
                  {selectedItems.length > 0 && (
                    <div className="bg-emerald-400/5 border border-emerald-400/20 rounded-xl p-3 space-y-1.5">
                      {selectedItems.map(i => (
                        <div key={i.saleItemId} className="flex justify-between text-xs">
                          <span className="text-on-surface-variant">{i.name} ×{i.quantity}</span>
                          <span className="text-on-surface">₹{(i.price * i.quantity).toFixed(2)}</span>
                        </div>
                      ))}
                      <div className="border-t border-outline-variant/15 pt-1.5 flex justify-between font-bold">
                        <span className="text-on-surface text-sm">Total Refund</span>
                        <span className="text-primary text-sm">₹{totalRefund.toFixed(2)}</span>
                      </div>
                    </div>
                  )}

                  {/* ✅ Submit button — always in footer, always visible */}
                  <button
                    onClick={handleSubmit}
                    disabled={submitting || selectedItems.length === 0 || !reason}
                    className="btn-primary w-full justify-center py-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting
                      ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                      : <>
                          <span className="material-symbols-outlined text-sm">assignment_return</span>
                          {selectedItems.length > 0
                            ? `Process Return · ₹${totalRefund.toFixed(2)}`
                            : 'Process Return'}
                        </>
                    }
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
