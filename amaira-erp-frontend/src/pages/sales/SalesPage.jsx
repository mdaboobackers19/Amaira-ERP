// ✅ OPTIMIZED: SalesPage.jsx
// Performance fixes:
//   1. useSalesCache() — no re-fetch on back-navigation (instant render from cache)
//   2. Debounced search input — no lag while typing
//   3. useMemo for filtered/totals — no recalc on unrelated state changes
//   4. Skeleton table rows instead of spinner — smoother perceived loading
//   5. Error state with retry button
//   6. refreshAfterReturn calls cache.refresh() not a new saleApi.getAll()

import { useState, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSalesCache } from '../../hooks/useSalesCache'
import { returnApi } from '../../services/api'
import { useColumnConfig } from '../../hooks/useColumnConfig'
import ColumnCustomizer from '../../components/ui/ColumnCustomizer'
import { round2 } from '../../utils/gst'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import { useDebounce } from '../../hooks/useDebounce'

const DEFAULT_COLS = [
  { id: 'invoice',  label: 'Invoice',  visible: true,  required: true },
  { id: 'customer', label: 'Customer', visible: true,  required: true },
  { id: 'type',     label: 'Type',     visible: true  },
  { id: 'items',    label: 'Items',    visible: true  },
  { id: 'taxable',  label: 'Taxable',  visible: false },
  { id: 'gst',      label: 'GST',      visible: true  },
  { id: 'total',    label: 'Total',    visible: true,  required: true },
  { id: 'date',     label: 'Date',     visible: true  },
  { id: 'actions',  label: 'Actions',  visible: true,  required: true },
]

const RETURN_REASONS = [
  'Defective product','Wrong size','Wrong color','Customer changed mind',
  'Damaged in transit','Quality issue','Other',
]

// ── Print ────────────────────────────────────────────────
const printBill = (sale, mode = 'thermal') => {
  const items = sale.items || []
  const pays  = sale.payments || []
  const cgst  = items.reduce((s, i) => s + (i.gstAmount || 0) / 2, 0)
  const rows  = items.map(i => `
    <tr>
      <td style="padding:4px 6px;border-bottom:1px dashed #eee;">
        <strong>${i.variant?.product?.name || 'Item'}</strong><br/>
        <small>${i.variant?.size||''}/${i.variant?.color||''}</small>
      </td>
      <td style="text-align:center;padding:4px;">${i.quantity}</td>
      <td style="text-align:right;padding:4px;">₹${(i.price||0).toFixed(2)}</td>
      <td style="text-align:right;padding:4px;color:#8523dd;">${i.gstPercent||0}%</td>
      <td style="text-align:right;padding:4px 6px;font-weight:600;">₹${(i.finalAmount||0).toFixed(2)}</td>
    </tr>`).join('')

  const html = `<!DOCTYPE html><html><head><title>Invoice ${sale.invoiceNo}</title>
<style>*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Courier New',monospace;font-size:${mode==='thermal'?'11px':'12px'};width:${mode==='thermal'?'80mm':'210mm'};padding:${mode==='thermal'?'4mm':'15mm'}}
h2{text-align:center;font-size:15px;color:#006a6a}.line{border-top:1px dashed #ccc;margin:6px 0}
table{width:100%;border-collapse:collapse}th{font-size:9px;padding:4px;text-align:left;border-bottom:2px solid #006a6a}
.grand td{background:#006a6a;color:#fff;font-weight:bold;padding:5px 6px}
@media print{@page{margin:0;size:${mode==='thermal'?'80mm auto':'A4'}}}</style></head>
<body><h2>AMAIRA</h2><div class="line"></div>
<table><tbody>
<tr><td><strong>Invoice:</strong></td><td>${sale.invoiceNo}</td></tr>
<tr><td><strong>Customer:</strong></td><td>${sale.customerName}</td></tr>
<tr><td><strong>Mobile:</strong></td><td>${sale.mobileNumber||'—'}</td></tr>
</tbody></table><div class="line"></div>
<table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>GST</th><th>Total</th></tr></thead>
<tbody>${rows}</tbody></table><div class="line"></div>
<table><tbody>
<tr><td>Subtotal</td><td style="text-align:right">₹${(sale.subTotal||0).toFixed(2)}</td></tr>
<tr><td>CGST</td><td style="text-align:right">₹${cgst.toFixed(2)}</td></tr>
<tr><td>SGST</td><td style="text-align:right">₹${cgst.toFixed(2)}</td></tr>
<tr class="grand"><td>TOTAL</td><td style="text-align:right">₹${(sale.totalAmount||0).toFixed(2)}</td></tr>
</tbody></table><div class="line"></div>
${pays.map(p=>`<p>${p.method}: ₹${(p.amount||0).toFixed(2)}</p>`).join('')}
<div class="line"></div><p style="text-align:center;font-size:10px;">Thank you!</p>
</body></html>`
  const win = window.open('', '_blank', 'width=480,height=680')
  win.document.write(html); win.document.close()
  win.focus(); setTimeout(() => { win.print(); win.close() }, 400)
}

// ── Skeleton row ─────────────────────────────────────────
function SkeletonRow({ cols }) {
  return (
    <tr>
      {cols.map(col => (
        <td key={col.id} className="px-3 py-3">
          <div className="h-4 bg-surface-container rounded animate-pulse"
               style={{ width: `${55 + Math.random() * 35}%` }} />
        </td>
      ))}
    </tr>
  )
}

// ── Bill Modal ────────────────────────────────────────────
function BillModal({ sale, onClose, onReturn }) {
  if (!sale) return null
  const items    = sale.items || []
  const pays     = sale.payments || []
  const cgst     = items.reduce((s, i) => s + (i.gstAmount || 0) / 2, 0)
  const canReturn = items.some(i => i.quantity - (i.returnedQty || 0) > 0)

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 glass-card w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-slide-up">
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/15 sticky top-0 bg-[rgba(15,25,48,0.96)] backdrop-blur-xl">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-on-surface font-bold text-sm">{sale.invoiceNo}</h2>
              <span className={`badge ${sale.gstNumber?'badge-yellow':'badge-cyan'}`}>{sale.gstNumber?'B2B':'B2C'}</span>
            </div>
            <p className="text-outline text-xs mt-0.5">
              {sale.customerName} · {sale.mobileNumber}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => printBill(sale,'thermal')} className="btn-secondary text-xs px-3 py-1.5 gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-sm">receipt</span>Thermal
            </button>
            <button onClick={() => printBill(sale,'a4')} className="btn-secondary text-xs px-3 py-1.5 gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-sm">print</span>A4
            </button>
            <button onClick={onClose} className="btn-ghost p-2 cursor-pointer">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3 text-xs">
            {[{l:'Customer',v:sale.customerName},{l:'Mobile',v:sale.mobileNumber||'—'},
              {l:'GSTIN',v:sale.gstNumber||'—'},{l:'City',v:sale.city||'—'},
              {l:'State',v:sale.state||'—'},{l:'Type',v:sale.saleType},
            ].map(({l,v})=>(
              <div key={l}>
                <p className="text-outline text-[10px] uppercase tracking-wider">{l}</p>
                <p className="text-on-surface font-medium mt-0.5">{v}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl overflow-hidden border border-outline-variant/15">
            <table className="w-full text-xs">
              <thead className="bg-surface-container/40 border-b border-outline-variant/10">
                <tr>{['Product','Brand','Size/Color','Qty','Price','GST','Total','Returned'].map(h=>(
                  <th key={h} className="px-2 py-2 text-left text-outline font-medium">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/8">
                {items.map(item=>(
                  <tr key={item.id}>
                    <td className="px-2 py-2 text-on-surface font-medium">{item.variant?.product?.name||'—'}</td>
                    <td className="px-2 py-2 text-on-surface-variant">{item.variant?.product?.brand?.name||'—'}</td>
                    <td className="px-2 py-2 text-on-surface-variant">{item.variant?.size}/{item.variant?.color}</td>
                    <td className="px-2 py-2 text-center">{item.quantity}</td>
                    <td className="px-2 py-2">₹{(item.price||0).toFixed(2)}</td>
                    <td className="px-2 py-2 text-tertiary">{item.gstPercent||0}%</td>
                    <td className="px-2 py-2 text-primary font-semibold">₹{(item.finalAmount||0).toFixed(2)}</td>
                    <td className="px-2 py-2">
                      {(item.returnedQty||0)>0
                        ? <span className="text-error text-xs">{item.returnedQty} returned</span>
                        : <span className="text-outline text-xs">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-surface-container rounded-xl p-4 text-xs space-y-2">
              <p className="text-outline text-[10px] uppercase tracking-wider mb-2">Tax Summary</p>
              {[{l:'Taxable',v:`₹${(sale.subTotal||0).toFixed(2)}`},
                {l:'CGST',v:`₹${cgst.toFixed(2)}`},{l:'SGST',v:`₹${cgst.toFixed(2)}`},
                ...(sale.billDiscount>0?[{l:'Discount',v:`-₹${sale.billDiscount.toFixed(2)}`}]:[]),
              ].map(({l,v})=>(<div key={l} className="flex justify-between text-on-surface-variant"><span>{l}</span><span>{v}</span></div>))}
              <div className="flex justify-between font-bold text-on-surface border-t border-outline-variant/15 pt-2">
                <span>Grand Total</span><span className="text-primary">₹{(sale.totalAmount||0).toFixed(2)}</span>
              </div>
            </div>
            <div className="bg-surface-container rounded-xl p-4 text-xs space-y-2">
              <p className="text-outline text-[10px] uppercase tracking-wider mb-2">Payments</p>
              {pays.map((p,i)=>(
                <div key={i} className="flex justify-between text-on-surface-variant">
                  <span className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px] text-primary">
                      {p.method==='CASH'?'payments':p.method==='UPI'?'qr_code':'credit_card'}
                    </span>{p.method}
                  </span>
                  <span className="font-semibold">₹{(p.amount||0).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
          {canReturn ? (
            <button onClick={() => { onClose(); onReturn(sale) }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-orange-400/25 bg-orange-400/5 text-orange-400 hover:bg-orange-400/10 transition-colors text-sm font-medium cursor-pointer">
              <span className="material-symbols-outlined text-sm">assignment_return</span>
              Initiate Return
            </button>
          ) : (
            <p className="text-center text-outline text-xs py-2">All items have been returned</p>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Inline Return Panel ───────────────────────────────────
function InlineReturnPanel({ sale, onClose, onDone }) {
  const [returnItems, setReturnItems] = useState(() =>
    (sale.items || [])
      .map(item => ({
        saleItemId: item.id,
        quantity:   0,
        maxQty:     item.quantity - (item.returnedQty || 0),
        name:       item.variant?.product?.name || 'Item',
        size:       item.variant?.size || '—',
        color:      item.variant?.color || '—',
        saleItem:   item,
      }))
      .filter(i => i.maxQty > 0)
  )
  const [reason,     setReason]     = useState('')
  const [submitting, setSubmitting] = useState(false)

  const updateQty = (id, val) => {
    const item = returnItems.find(i => i.saleItemId === id)
    const qty  = Math.min(Math.max(0, parseInt(val) || 0), item?.maxQty || 0)
    setReturnItems(p => p.map(i => i.saleItemId === id ? { ...i, quantity: qty } : i))
  }

  const selected = returnItems.filter(i => i.quantity > 0)
  const refund   = round2(selected.reduce((s, i) =>
    s + round2((i.saleItem.finalAmount / i.saleItem.quantity) * i.quantity), 0))

  const handleSubmit = async () => {
    if (!selected.length) { toast.error('Select at least one item'); return }
    if (!reason.trim())   { toast.error('Return reason required');   return }
    setSubmitting(true)
    try {
      await returnApi.create({
        saleId: sale.id, reason,
        items: selected.map(i => ({ saleItemId: i.saleItemId, quantity: i.quantity })),
      })
      toast.success('Return processed!')
      onDone()
    } catch (e) { toast.error(e.response?.data?.message || 'Return failed') }
    finally { setSubmitting(false) }
  }

  return (
    <div className="glass-card overflow-hidden animate-slide-up border border-orange-400/20">
      <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-orange-400 text-base">assignment_return</span>
          <div>
            <h3 className="text-on-surface font-bold text-sm">Return — {sale.invoiceNo}</h3>
            <p className="text-outline text-xs mt-0.5">{sale.customerName}</p>
          </div>
        </div>
        <button onClick={onClose} className="btn-ghost p-2 cursor-pointer">
          <span className="material-symbols-outlined text-sm">close</span>
        </button>
      </div>
      <div className="p-5 space-y-4">
        <div className="space-y-3">
          {returnItems.map(item => (
            <div key={item.saleItemId} className="flex items-center gap-4 p-3 bg-surface-container rounded-xl border border-outline-variant/10">
              <div className="flex-1 min-w-0">
                <p className="text-on-surface text-xs font-semibold">{item.name}</p>
                <p className="text-outline text-[10px]">{item.size}/{item.color} · Max: {item.maxQty}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button onClick={() => updateQty(item.saleItemId, item.quantity - 1)}
                  className="w-7 h-7 rounded-lg bg-surface-container-high text-sm font-bold text-on-surface flex items-center justify-center cursor-pointer">−</button>
                <span className="w-8 text-center text-sm font-bold text-on-surface">{item.quantity}</span>
                <button onClick={() => updateQty(item.saleItemId, item.quantity + 1)}
                  className="w-7 h-7 rounded-lg bg-surface-container-high text-sm font-bold text-on-surface flex items-center justify-center cursor-pointer">+</button>
                <button onClick={() => updateQty(item.saleItemId, item.maxQty)}
                  className="text-[10px] text-primary hover:underline w-8 cursor-pointer">Max</button>
              </div>
            </div>
          ))}
        </div>
        {selected.length > 0 && (
          <div className="bg-emerald-400/5 border border-emerald-400/20 rounded-xl p-3 text-xs">
            <div className="flex justify-between font-bold">
              <span className="text-on-surface">Refund Total</span>
              <span className="text-primary">₹{refund.toFixed(2)}</span>
            </div>
          </div>
        )}
        <div>
          <label className="label">Return Reason *</label>
          <select className="select-field" value={reason} onChange={e => setReason(e.target.value)}>
            <option value="">Select reason...</option>
            {RETURN_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="flex gap-3">
          <button onClick={onClose} className="btn-secondary flex-1 justify-center cursor-pointer">Cancel</button>
          <button onClick={handleSubmit}
            disabled={submitting || !selected.length || !reason.trim()}
            className="btn-primary flex-1 justify-center cursor-pointer">
            {submitting
              ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
              : <><span className="material-symbols-outlined text-sm">assignment_return</span>Confirm · ₹{refund.toFixed(2)}</>}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main SalesPage ────────────────────────────────────────
export default function SalesPage() {
  // ✅ PERF: useSalesCache — instant load on back-navigation, no duplicate API calls
  const { sales, loading, error, refresh } = useSalesCache()

  const [search,        setSearch]        = useState('')
  const [viewSale,      setViewSale]      = useState(null)
  const [returnSale,    setReturnSale]    = useState(null)
  const [showHelp,      setShowHelp]      = useState(false)
  const [showColConfig, setShowColConfig] = useState(false)
  const navigate = useNavigate()

  const { columns, visibleColumns, toggleColumn, reorderColumns, resetToDefault } =
    useColumnConfig('sales', DEFAULT_COLS)

  // ✅ PERF: Debounced search — no filtering on every keystroke
  const debouncedSearch = useDebounce(search, 180)

  // ✅ PERF: useMemo — filtered list only recalculates when sales or search changes
  const filtered = useMemo(() => {
    if (!debouncedSearch.trim()) return sales
    const q = debouncedSearch.toLowerCase()
    return sales.filter(s =>
      s.customerName?.toLowerCase().includes(q) ||
      s.invoiceNo?.toLowerCase().includes(q) ||
      s.mobileNumber?.includes(q)
    )
  }, [sales, debouncedSearch])

  // ✅ PERF: Memoized totals
  const { totalRevenue, totalGST } = useMemo(() => ({
    totalRevenue: filtered.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0),
    totalGST:     filtered.reduce((s, sale) =>
      s + (sale.items || []).reduce((ss, i) => ss + (i.gstAmount || 0), 0), 0),
  }), [filtered])

  const handleInitiateReturn = useCallback((sale) => {
    setViewSale(null)
    setReturnSale(sale)
    setTimeout(() => {
      document.getElementById('inline-return-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
  }, [])

  // ✅ PERF: After return, call cache.refresh() not a raw API call
  const handleReturnDone = useCallback(async () => {
    setReturnSale(null)
    await refresh()
    toast.success('Return complete')
  }, [refresh])

  const renderCell = useCallback((col, sale) => {
    const saleGST = (sale.items || []).reduce((s, i) => s + (i.gstAmount || 0), 0)
    const isActive = returnSale?.id === sale.id

    switch (col.id) {
      case 'invoice':
        return <td key="invoice" className="px-3 py-3"><span className="text-primary font-mono text-xs">{sale.invoiceNo||'—'}</span></td>
      case 'customer':
        return <td key="customer" className="px-3 py-3">
          <p className="text-on-surface text-xs font-medium">{sale.customerName||'Walk-in'}</p>
          {sale.mobileNumber && <p className="text-outline text-[10px] mt-0.5">{sale.mobileNumber}</p>}
        </td>
      case 'type':
        return <td key="type" className="px-3 py-3">
          <div className="space-y-0.5">
            <span className={`badge ${sale.saleType==='ONLINE'?'badge-blue':'badge-cyan'}`}>{sale.saleType}</span>
            {sale.gstNumber && <span className="badge badge-yellow block">B2B</span>}
          </div>
        </td>
      case 'items':
        return <td key="items" className="px-3 py-3 text-on-surface-variant text-xs">{sale.items?.length??0}</td>
      case 'taxable':
        return <td key="taxable" className="px-3 py-3 text-on-surface-variant text-xs">₹{(sale.subTotal??0).toLocaleString('en-IN')}</td>
      case 'gst':
        return <td key="gst" className="px-3 py-3 text-tertiary text-xs">₹{saleGST.toFixed(0)}</td>
      case 'total':
        return <td key="total" className="px-3 py-3"><span className="text-primary font-semibold text-sm">₹{(sale.totalAmount??0).toLocaleString('en-IN')}</span></td>
      case 'date':
        return <td key="date" className="px-3 py-3 text-outline text-xs">
          {sale.createdAt ? format(new Date(sale.createdAt),'dd MMM yy') : '—'}
        </td>
      case 'actions':
        return <td key="actions" className="px-3 py-3">
          <div className="flex items-center gap-1">
            <button onClick={() => setViewSale(sale)}
              className="p-1.5 rounded-lg hover:bg-white/5 text-outline hover:text-primary transition-colors cursor-pointer" title="View Bill">
              <span className="material-symbols-outlined text-sm">receipt_long</span>
            </button>
            <button onClick={() => printBill(sale)}
              className="p-1.5 rounded-lg hover:bg-white/5 text-outline hover:text-primary transition-colors cursor-pointer" title="Print">
              <span className="material-symbols-outlined text-sm">print</span>
            </button>
            <button onClick={() => isActive ? setReturnSale(null) : handleInitiateReturn(sale)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${isActive ? 'bg-orange-400/15 text-orange-400' : 'hover:bg-white/5 text-outline hover:text-orange-400'}`}
              title={isActive ? 'Close return' : 'Initiate Return'}>
              <span className="material-symbols-outlined text-sm">assignment_return</span>
            </button>
          </div>
        </td>
      default: return <td key={col.id} />
    }
  }, [returnSale, handleInitiateReturn])

  return (
    <>
      {showColConfig && (
        <ColumnCustomizer columns={columns} onToggle={toggleColumn}
          onReorder={reorderColumns} onReset={resetToDefault}
          onClose={() => setShowColConfig(false)} />
      )}
      {viewSale && (
        <BillModal sale={viewSale} onClose={() => setViewSale(null)} onReturn={handleInitiateReturn} />
      )}

      <div className="space-y-5 animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title flex items-center gap-2">
              Sales
              <button onClick={() => setShowHelp(!showHelp)}
                className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
                <span className="material-symbols-outlined text-base">help_outline</span>
              </button>
            </h1>
            <p className="page-subtitle">
              {loading ? 'Loading...' : `${sales.length} transaction${sales.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowColConfig(true)} className="btn-ghost p-2 cursor-pointer" title="Customize columns">
              <span className="material-symbols-outlined text-sm">view_column</span>
            </button>
            <button onClick={refresh} disabled={loading} className="btn-ghost p-2 cursor-pointer" title="Refresh">
              <span className={`material-symbols-outlined text-sm ${loading ? 'animate-spin' : ''}`}>refresh</span>
            </button>
            <button onClick={() => navigate('/sales/new')} className="btn-primary cursor-pointer">
              <span className="material-symbols-outlined text-sm">add</span>New Sale
            </button>
          </div>
        </div>

        {/* Error state */}
        {error && !loading && (
          <div className="glass-card p-5 border border-error/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-error">error</span>
              <p className="text-on-surface text-sm">{error}</p>
            </div>
            <button onClick={refresh} className="btn-secondary text-xs cursor-pointer">
              <span className="material-symbols-outlined text-sm">refresh</span>Retry
            </button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label:'Total Transactions', value: loading ? '—' : sales.length,                                                   color:'text-on-surface' },
            { label:'Total Revenue',      value: loading ? '—' : `₹${totalRevenue.toLocaleString('en-IN')}`,                    color:'text-primary' },
            { label:'Total GST',          value: loading ? '—' : `₹${totalGST.toLocaleString('en-IN',{maximumFractionDigits:0})}`, color:'text-tertiary' },
          ].map(({label,value,color}) => (
            <div key={label} className="stat-card">
              <p className={`text-2xl font-extrabold ${loading ? 'text-outline' : color}`}>
                {loading
                  ? <span className="inline-block h-8 w-20 bg-surface-container rounded animate-pulse" />
                  : value}
              </p>
              <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        {/* Inline return panel */}
        {returnSale && (
          <div id="inline-return-panel">
            <InlineReturnPanel
              sale={returnSale}
              onClose={() => setReturnSale(null)}
              onDone={handleReturnDone}
            />
          </div>
        )}

        {/* Table */}
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-3">
            <div className="relative flex-1 max-w-xs">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
              <input
                className="input-field pl-9 py-2 text-xs"
                placeholder="Search invoice, customer, mobile..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <table className="erp-table">
              <thead>
                <tr>
                  {visibleColumns.map(col => (
                    <th key={col.id} className="px-3 py-3 text-left text-outline text-xs font-semibold">{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* ✅ PERF: Skeleton rows — much better UX than spinner */}
                {Array.from({ length: 8 }).map((_, i) => (
                  <SkeletonRow key={i} cols={visibleColumns} />
                ))}
              </tbody>
            </table>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-outline text-sm">
              {search ? 'No results found' : 'No sales yet'}
            </div>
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
                  {filtered.map(sale => (
                    <tr key={sale.id} className={returnSale?.id === sale.id ? 'bg-orange-400/5' : ''}>
                      {visibleColumns.map(col => renderCell(col, sale))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
