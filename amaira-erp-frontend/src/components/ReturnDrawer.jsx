// ✅ FIXED: ReturnDrawer.jsx
//
// BUG: "Process Return · ₹X" button was hidden below the visible panel area.
// ROOT CAUSE: The footer section (reason chips + refund summary + button) was
// flex-shrink-0 but its content height was variable. When "Other" reason added
// a text input, the footer grew taller than remaining space. The drawer clips
// at screen height with overflow:hidden → button disappeared off-screen.
//
// FIX ARCHITECTURE:
//   ┌─────────────────────────────────┐  ← HEADER (flex-shrink-0, fixed)
//   │  Title / close button           │
//   ├─────────────────────────────────┤
//   │                                 │
//   │  SCROLLABLE BODY (flex-1)       │  ← ALL variable content scrolls here:
//   │  • Sale summary strip           │    items, qty controls, reason chips
//   │  • Item rows with qty controls  │    The "Other" text input is here too
//   │  • Return Reason section        │    so it NEVER affects footer height
//   │                                 │
//   ├─────────────────────────────────┤
//   │  FOOTER (flex-shrink-0, fixed)  │  ← ONLY 2 elements:
//   │  • Refund total row             │    1. Refund total
//   │  • [Process Return] button      │    2. Submit button
//   └─────────────────────────────────┘  Always visible regardless of scroll
//
// PRINT_TYPE: Thermal always visible; A4 shown only when PRINT_TYPE = 'A4'

import { useState, useEffect } from 'react'
import { returnApi } from '../services/api'
import { fmtINR, round2 } from '../utils/gst'
import toast from 'react-hot-toast'

const RETURN_REASONS = [
  'Defective product', 'Wrong size', 'Wrong color',
  'Customer changed mind', 'Damaged in transit', 'Quality issue', 'Other',
]

export default function ReturnDrawer({ sale, onClose, onSuccess }) {
  const [returnItems, setReturnItems] = useState(
    (sale?.items || [])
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
  const [reason,       setReason]       = useState('')
  const [customReason, setCustomReason] = useState('')
  const [submitting,   setSubmitting]   = useState(false)
  const [done,         setDone]         = useState(false)

  // ESC to close + lock body scroll
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', h)
      document.body.style.overflow = ''
    }
  }, [onClose])

  if (!sale) return null

  const updateQty = (id, val) =>
    setReturnItems(prev => prev.map(i =>
      i.saleItemId === id
        ? { ...i, quantity: Math.min(Math.max(0, parseInt(val) || 0), i.maxQty) }
        : i
    ))

  const selected        = returnItems.filter(i => i.quantity > 0)
  const totalRefund     = round2(selected.reduce((s, i) => s + i.price * i.quantity, 0))
  const effectiveReason = reason === 'Other' ? customReason.trim() : reason
  const canSubmit       = selected.length > 0 && !!effectiveReason && !submitting

  const handleSubmit = async () => {
    if (!selected.length) { toast.error('Select at least one item to return'); return }
    if (!effectiveReason) { toast.error('Select a return reason'); return }
    setSubmitting(true)
    try {
      await returnApi.create({
        saleId: sale.id,
        reason: effectiveReason,
        items:  selected.map(i => ({ saleItemId: i.saleItemId, quantity: i.quantity })),
      })
      toast.success('Return processed successfully!')
      setDone(true)
      onSuccess?.()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Return failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[300]" onClick={onClose} />

      {/* Drawer shell — full screen height, strict flex column */}
      <div
        className="fixed right-0 top-0 h-full w-full max-w-lg z-[310] flex flex-col shadow-2xl animate-slide-right"
        style={{ background: 'rgba(9,19,40,0.98)', backdropFilter: 'blur(20px)' }}
      >

        {/* ══ HEADER — never scrolls ══════════════════════════════════ */}
        <div className="flex-shrink-0 flex items-center justify-between px-5 py-4 border-b border-outline-variant/15">
          <div>
            <h2 className="text-on-surface font-bold text-sm flex items-center gap-2">
              <span className="material-symbols-outlined text-secondary text-base">assignment_return</span>
              Initiate Return
            </h2>
            <p className="text-outline text-[11px] mt-0.5">
              {sale.invoiceNo} · {sale.customerName}
              <span className="ml-2 opacity-50">ESC to close</span>
            </p>
          </div>
          <button type="button" onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-error/10 hover:text-error text-outline transition-colors cursor-pointer"
            title="Close (ESC)">
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>

        {/* ══ SCROLLABLE BODY — all variable-height content ═══════════ */}
        <div className="flex-1 overflow-y-auto min-h-0">

          {/* ── Success state ── */}
          {done && (
            <div className="flex flex-col items-center justify-center min-h-full text-center p-8 space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-400/10 border border-emerald-400/30 flex items-center justify-center">
                <span className="material-symbols-outlined text-emerald-400 text-3xl"
                      style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              </div>
              <div>
                <h3 className="text-on-surface font-bold text-lg">Return Processed!</h3>
                <p className="text-on-surface-variant text-sm mt-1">
                  Refund: <span className="text-primary font-bold">{fmtINR(totalRefund)}</span>
                </p>
                <p className="text-outline text-xs mt-1">Stock has been restored to inventory</p>
              </div>
              <button type="button" onClick={onClose} className="btn-primary cursor-pointer">
                <span className="material-symbols-outlined text-sm">check</span>
                Done
              </button>
            </div>
          )}

          {/* ── Nothing returnable ── */}
          {!done && returnItems.length === 0 && (
            <div className="flex flex-col items-center justify-center min-h-full p-8 space-y-3 text-center">
              <span className="material-symbols-outlined text-5xl text-outline/20">assignment_return</span>
              <p className="text-outline text-sm">All items in this sale have already been returned.</p>
              <button type="button" onClick={onClose} className="btn-secondary cursor-pointer">Close</button>
            </div>
          )}

          {/* ── Main return form ── */}
          {!done && returnItems.length > 0 && (
            <>
              {/* Sale summary bar */}
              <div className="px-5 py-2.5 bg-surface-container/30 border-b border-outline-variant/8 text-xs flex flex-wrap gap-x-5 gap-y-1">
                <span className="text-outline">Invoice: <span className="text-on-surface font-medium">{sale.invoiceNo}</span></span>
                <span className="text-outline">Sale Total: <span className="text-primary font-medium">{fmtINR(sale.totalAmount)}</span></span>
                <span className="text-outline">Returnable: <span className="text-on-surface font-medium">{returnItems.length} item{returnItems.length !== 1 ? 's' : ''}</span></span>
              </div>

              {/* Item list with quantity controls */}
              <div className="divide-y divide-outline-variant/8">
                {returnItems.map(item => (
                  <div key={item.saleItemId} className="px-5 py-4">
                    {/* Item details */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-on-surface text-xs font-semibold leading-snug">{item.name}</p>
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
                      <p className="text-primary text-xs font-bold flex-shrink-0">{fmtINR(item.price)}/pc</p>
                    </div>

                    {/* Qty stepper */}
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-on-surface-variant text-xs">Return qty:</span>
                      <div className="flex items-center gap-1.5">
                        <button type="button"
                          onClick={() => updateQty(item.saleItemId, item.quantity - 1)}
                          className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-base font-bold text-on-surface transition-colors flex items-center justify-center cursor-pointer select-none">
                          −
                        </button>
                        <input type="number" min={0} max={item.maxQty}
                          value={item.quantity}
                          onChange={e => updateQty(item.saleItemId, e.target.value)}
                          className="input-field w-16 text-center py-1.5 text-sm font-bold" />
                        <button type="button"
                          onClick={() => updateQty(item.saleItemId, item.quantity + 1)}
                          className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-base font-bold text-on-surface transition-colors flex items-center justify-center cursor-pointer select-none">
                          +
                        </button>
                        <button type="button"
                          onClick={() => updateQty(item.saleItemId, item.maxQty)}
                          className="text-[11px] text-primary hover:underline cursor-pointer">
                          All ({item.maxQty})
                        </button>
                      </div>
                      {item.quantity > 0 && (
                        <span className="text-emerald-400 text-xs font-semibold ml-auto">
                          = {fmtINR(item.price * item.quantity)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Return Reason — inside scrollable body ── */}
              {/* This section is here (not in footer) so it doesn't push the button off-screen */}
              <div className="px-5 pt-4 pb-6 border-t border-outline-variant/10">
                <label className="label block mb-2.5">Return Reason *</label>

                <div className="flex flex-wrap gap-2">
                  {RETURN_REASONS.map(r => (
                    <button key={r} type="button" onClick={() => setReason(r)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer
                        ${reason === r
                          ? 'bg-primary/15 border-primary/40 text-primary font-semibold'
                          : 'border-outline-variant/20 text-on-surface-variant hover:border-primary/30 hover:text-on-surface'
                        }`}>
                      {r}
                    </button>
                  ))}
                </div>

                {/* "Other" free-text input — inside scroll, never affects footer */}
                {reason === 'Other' && (
                  <input
                    className="input-field mt-3 text-xs"
                    placeholder="Describe the reason for return..."
                    value={customReason}
                    onChange={e => setCustomReason(e.target.value)}
                    autoFocus
                  />
                )}

                {/* Helper hint */}
                {selected.length === 0 && (
                  <p className="text-outline text-[11px] mt-3 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm">info</span>
                    Set a return quantity for at least one item above
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        {/* ══ END SCROLLABLE BODY ══════════════════════════════════════ */}

        {/* ══ FOOTER — fixed height, always on-screen ═════════════════
            Contains ONLY the refund total + submit button.
            Height is predictable (no variable content) so it never
            overflows or clips the button.
        ════════════════════════════════════════════════════════════ */}
        {!done && returnItems.length > 0 && (
          <div
            className="flex-shrink-0 border-t border-outline-variant/20 px-5 pt-3 pb-5 space-y-3"
            style={{ background: 'rgba(9,19,40,0.98)' }}
          >
            {/* Refund summary row */}
            <div className="flex items-center justify-between">
              <div>
                {selected.length > 0 ? (
                  <>
                    <p className="text-on-surface-variant text-xs">
                      {selected.length} item{selected.length !== 1 ? 's' : ''} selected
                    </p>
                    <p className="text-outline text-[10px]">Process refund at counter after confirmation</p>
                  </>
                ) : (
                  <p className="text-outline text-xs">No items selected yet</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-outline text-[10px] uppercase tracking-wider leading-none mb-0.5">Total Refund</p>
                <p className={`text-xl font-bold leading-tight ${selected.length > 0 ? 'text-primary' : 'text-outline/40'}`}>
                  {fmtINR(totalRefund)}
                </p>
              </div>
            </div>

            {/* ✅ Submit button — always visible, prominent */}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl
                          text-sm font-bold transition-all select-none
                ${canSubmit
                  ? 'bg-gradient-to-r from-primary to-tertiary text-on-primary cursor-pointer shadow-lg hover:opacity-90 active:scale-[0.98]'
                  : 'bg-surface-container-high text-outline cursor-not-allowed'
                }`}
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-base">assignment_return</span>
                  {canSubmit
                    ? `Process Return · ${fmtINR(totalRefund)}`
                    : 'Process Return'
                  }
                </>
              )}
            </button>
          </div>
        )}
        {/* ══ END FOOTER ═══════════════════════════════════════════════ */}

      </div>
    </>
  )
}
