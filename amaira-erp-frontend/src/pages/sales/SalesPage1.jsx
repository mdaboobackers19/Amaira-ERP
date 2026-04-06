// ✅ FIXED: SalesPage.jsx — ReturnDrawer + PRINT_TYPE config + auto-print
// Changes:
//   1. "Initiate Return" opens ReturnDrawer (not navigate to /returns)
//   2. A4 print button visible only when PRINT_TYPE = A4 (profile option)
//   3. AUTO_PRINT_ON_SALE triggers print after sale (from NewSalePage)
//   4. printBill uses CompanyProfile data in header

import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { saleApi, profileOptionApi, companyApi } from '../../services/api'
import { fmtINR } from '../../utils/gst'
import toast from 'react-hot-toast'
import { format } from 'date-fns'
import ReturnDrawer from '../../components/ReturnDrawer'

// ── Print functions ────────────────────────────────────────────
const buildPrintHTML = (sale, company, mode = 'thermal') => {
  const items    = sale.items || []
  const pays     = sale.payments || []
  const isThermal = mode === 'thermal'
  const cgst     = items.reduce((s, i) => s + (i.gstAmount || 0) / 2, 0)
  const sgst     = cgst
  const compName = company?.name || 'Amaira'

  const rows = items.map(i => `
    <tr>
      <td style="padding:4px 6px;border-bottom:1px dashed #eee;">
        <strong>${i.variant?.product?.name || 'Item'}</strong><br/>
        <small style="color:#888">${i.variant?.size || ''}/${i.variant?.color || ''}</small>
        ${(i.itemDiscount || 0) > 0 ? `<br/><small style="color:#16a34a">Disc: -₹${i.itemDiscount}/pc</small>` : ''}
      </td>
      <td style="text-align:center;padding:4px;">${i.quantity}</td>
      <td style="text-align:right;padding:4px;">₹${(i.price || 0).toFixed(2)}</td>
      <td style="text-align:right;padding:4px;color:#8523dd;">${i.gstPercent || 0}%</td>
      <td style="text-align:right;padding:4px 6px;font-weight:600;">₹${(i.finalAmount || 0).toFixed(2)}</td>
    </tr>`).join('')

  return `<!DOCTYPE html>
<html><head><title>Invoice ${sale.invoiceNo}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Courier New',monospace; font-size:${isThermal ? '11px' : '12px'};
         width:${isThermal ? '80mm' : '210mm'}; padding:${isThermal ? '4mm' : '15mm'}; color:#1a2332; }
  h2 { text-align:center; font-size:${isThermal ? '15px' : '20px'}; color:#006a6a; margin-bottom:2px; }
  .subtitle { text-align:center; font-size:10px; color:#596065; }
  .center { text-align:center; }
  .line { border-top:1px dashed #ccc; margin:6px 0; }
  .double-line { border-top:2px solid #006a6a; margin:6px 0; }
  table { width:100%; border-collapse:collapse; }
  th { background:#f1f4f7; font-size:${isThermal ? '9px' : '10px'}; padding:4px 6px;
       text-align:left; border-bottom:2px solid #006a6a; color:#596065; }
  .total-row td { font-weight:bold; padding:4px 6px; border-top:1px solid #ccc; }
  .grand-total { background:#006a6a; color:#fff; font-size:${isThermal ? '13px' : '15px'}; }
  .grand-total td { padding:6px 8px; }
  .gstin { color:#006a6a; font-size:9px; font-weight:600; }
  @media print { @page { margin:0; size:${isThermal ? '80mm auto' : 'A4 portrait'}; } }
</style></head>
<body>
  <h2>${compName}</h2>
  ${company?.address ? `<p class="subtitle">${company.address}</p>` : ''}
  ${company?.city ? `<p class="subtitle">${company.city}${company.state ? ', ' + company.state : ''}</p>` : ''}
  ${company?.phone ? `<p class="subtitle">Ph: ${company.phone}</p>` : ''}
  ${company?.gstNumber ? `<p class="gstin center">GSTIN: ${company.gstNumber}</p>` : ''}
  <div class="double-line"></div>
  <p class="center" style="font-size:12px;font-weight:700;color:#006a6a;">TAX INVOICE</p>
  <p class="center" style="font-size:9px;color:#596065;">${sale.gstNumber ? 'B2B' : 'B2C'}</p>
  <div class="line"></div>
  <table><tbody>
    <tr><td><strong>Invoice:</strong></td><td>${sale.invoiceNo}</td></tr>
    <tr><td><strong>Date:</strong></td><td>${format(new Date(sale.saleDate || sale.createdAt), 'dd MMM yyyy HH:mm')}</td></tr>
    <tr><td><strong>Customer:</strong></td><td>${sale.customerName}</td></tr>
    <tr><td><strong>Mobile:</strong></td><td>${sale.mobileNumber || '—'}</td></tr>
    ${sale.gstNumber ? `<tr><td><strong>GSTIN:</strong></td><td>${sale.gstNumber}</td></tr>` : ''}
    ${sale.city ? `<tr><td><strong>City:</strong></td><td>${sale.city}${sale.state ? ', ' + sale.state : ''}</td></tr>` : ''}
  </tbody></table>
  <div class="line"></div>
  <table>
    <thead><tr><th>Product</th><th>Qty</th><th>Rate</th><th>GST</th><th>Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="line"></div>
  <table><tbody>
    <tr><td style="padding:3px 6px;color:#596065">Taxable Value</td><td style="text-align:right;padding:3px 6px">₹${(sale.subTotal||0).toFixed(2)}</td></tr>
    <tr><td style="padding:3px 6px;color:#8523dd">CGST</td><td style="text-align:right;padding:3px 6px;color:#8523dd">₹${cgst.toFixed(2)}</td></tr>
    <tr><td style="padding:3px 6px;color:#8523dd">SGST</td><td style="text-align:right;padding:3px 6px;color:#8523dd">₹${sgst.toFixed(2)}</td></tr>
    ${(sale.billDiscount||0) > 0 ? `<tr><td style="padding:3px 6px;color:#16a34a">Discount</td><td style="text-align:right;padding:3px 6px;color:#16a34a">-₹${sale.billDiscount.toFixed(2)}</td></tr>` : ''}
    ${(sale.deliveryCharges||0) > 0 ? `<tr><td style="padding:3px 6px;color:#596065">Delivery</td><td style="text-align:right;padding:3px 6px">₹${sale.deliveryCharges.toFixed(2)}</td></tr>` : ''}
  </tbody></table>
  <table class="grand-total"><tbody>
    <tr><td>GRAND TOTAL</td><td style="text-align:right">₹${(sale.totalAmount||0).toFixed(2)}</td></tr>
  </tbody></table>
  <div class="line"></div>
  ${pays.map(p => `<p style="font-size:11px;padding:1px 6px;">${p.method}: ₹${(p.amount||0).toFixed(2)}</p>`).join('')}
  <div class="line"></div>
  <p class="center" style="font-size:10px;color:#596065;">Thank you for shopping with ${compName}!</p>
  ${isThermal ? `<p class="center" style="font-size:8px;color:#acb3b8;">${sale.invoiceNo}</p>` : ''}
</body></html>`
}

const triggerPrint = (sale, company, mode = 'thermal') => {
  const html = buildPrintHTML(sale, company, mode)
  const win  = window.open('', '_blank', 'width=520,height=700')
  if (!win) { toast.error('Allow popups to print receipts'); return }
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => { win.print(); win.close() }, 600)
}

// ── Bill detail modal ──────────────────────────────────────────
function BillModal({ sale, onClose, onReturn, company, printType }) {
  if (!sale) return null
  const items    = sale.items || []
  const pays     = sale.payments || []
  const cgst     = items.reduce((s, i) => s + (i.gstAmount || 0) / 2, 0)
  const sgst     = cgst
  const canReturn = items.some(i => i.quantity - (i.returnedQty || 0) > 0)
  const showA4    = !printType || printType === 'A4'

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 glass-card w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-slide-up">

        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/15 sticky top-0 bg-[rgba(15,25,48,0.96)] backdrop-blur-xl">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-on-surface font-bold text-sm">{sale.invoiceNo}</h2>
              <span className={`badge ${sale.gstNumber ? 'badge-yellow' : 'badge-cyan'}`}>
                {sale.gstNumber ? 'B2B' : 'B2C'}
              </span>
            </div>
            <p className="text-outline text-[10px] mt-0.5">
              {sale.customerName} · {sale.mobileNumber}
              {sale.createdAt ? ` · ${format(new Date(sale.createdAt), 'dd MMM yyyy')}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => triggerPrint(sale, company, 'thermal')}
              className="btn-secondary text-xs px-3 py-1.5 gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-sm">receipt</span>Thermal
            </button>
            {showA4 && (
              <button type="button" onClick={() => triggerPrint(sale, company, 'a4')}
                className="btn-secondary text-xs px-3 py-1.5 gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-sm">print</span>A4
              </button>
            )}
            <button type="button" onClick={onClose} className="btn-ghost p-2 cursor-pointer">
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Items */}
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr><th>Product</th><th>Qty</th><th>Rate</th><th>Disc</th><th>GST</th><th>Total</th></tr>
              </thead>
              <tbody>
                {items.map(item => (
                  <tr key={item.id}>
                    <td>
                      <p className="text-on-surface font-semibold text-xs">{item.variant?.product?.name}</p>
                      <p className="text-outline text-[10px]">{item.variant?.size}/{item.variant?.color}</p>
                    </td>
                    <td className="text-center text-xs">{item.quantity}</td>
                    <td className="text-xs">{fmtINR(item.price)}</td>
                    <td className="text-xs text-emerald-400">{item.itemDiscount > 0 ? `-${fmtINR(item.itemDiscount)}/pc` : '—'}</td>
                    <td className="text-xs text-tertiary">{fmtINR(item.gstAmount)}</td>
                    <td className="text-xs font-semibold">{fmtINR(item.finalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="glass-panel rounded-xl p-4 space-y-2">
            <div className="flex justify-between text-xs"><span className="text-outline">Subtotal</span><span>{fmtINR(sale.subTotal)}</span></div>
            <div className="flex justify-between text-xs"><span className="text-tertiary">CGST</span><span className="text-tertiary">{fmtINR(cgst)}</span></div>
            <div className="flex justify-between text-xs"><span className="text-tertiary">SGST</span><span className="text-tertiary">{fmtINR(sgst)}</span></div>
            {(sale.billDiscount||0) > 0 && <div className="flex justify-between text-xs"><span className="text-emerald-400">Discount</span><span className="text-emerald-400">-{fmtINR(sale.billDiscount)}</span></div>}
            <div className="flex justify-between font-bold border-t border-outline-variant/15 pt-2">
              <span className="text-on-surface text-sm">Grand Total</span>
              <span className="text-primary text-sm">{fmtINR(sale.totalAmount)}</span>
            </div>
          </div>

          {/* Payments */}
          <div className="flex gap-2 flex-wrap">
            {pays.map((p, i) => (
              <span key={i} className="badge badge-cyan text-xs">{p.method}: {fmtINR(p.amount)}</span>
            ))}
          </div>

          {/* Return button — ✅ Opens ReturnDrawer, NOT navigate */}
          {canReturn ? (
            <button type="button"
              onClick={() => { onClose(); onReturn(sale) }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border
                         border-orange-400/25 bg-orange-400/5 text-orange-400 hover:bg-orange-400/10
                         transition-colors text-sm font-medium cursor-pointer">
              <span className="material-symbols-outlined text-sm">assignment_return</span>
              Initiate Return for This Sale
            </button>
          ) : (
            <p className="text-center text-outline text-xs py-2">All items have been returned</p>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main SalesPage ─────────────────────────────────────────────
export default function SalesPage() {
  const navigate = useNavigate()
  const [sales,     setSales]     = useState([])
  const [loading,   setLoading]   = useState(true)
  const [search,    setSearch]    = useState('')
  const [viewSale,  setViewSale]  = useState(null)
  const [returnSale,setReturnSale]= useState(null)   // ✅ For ReturnDrawer
  const [stats,     setStats]     = useState({ total: 0, revenue: 0, gst: 0 })
  const [printType, setPrintType] = useState('THERMAL')  // from profile option
  const [company,   setCompany]   = useState(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [salesRes, optsRes, compRes] = await Promise.allSettled([
        saleApi.getAll(),
        profileOptionApi.getAllWithUser(),
        companyApi.getProfile(),
      ])

      if (salesRes.status === 'fulfilled') {
        const data = salesRes.value.data || []
        setSales(data)
        setStats({
          total:   data.length,
          revenue: data.reduce((s, x) => s + (x.totalAmount || 0), 0),
          gst:     data.reduce((s, x) => s + (x.items || []).reduce((ss, i) => ss + (i.gstAmount || 0), 0), 0),
        })
      }

      if (optsRes.status === 'fulfilled') {
        const opts   = optsRes.value.data || []
        const ptOpt  = opts.find(o => o.code === 'PRINT_TYPE')
        if (ptOpt?.effectiveValue) setPrintType(ptOpt.effectiveValue)
      }

      if (compRes.status === 'fulfilled') setCompany(compRes.value.data)
    } catch { /* non-critical */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  const filtered = search.trim()
    ? sales.filter(s =>
        s.invoiceNo?.toLowerCase().includes(search.toLowerCase()) ||
        s.customerName?.toLowerCase().includes(search.toLowerCase()) ||
        s.mobileNumber?.includes(search)
      )
    : sales

  const showA4 = printType === 'A4'

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── View Modal ── */}
      {viewSale && (
        <BillModal
          sale={viewSale}
          company={company}
          printType={printType}
          onClose={() => setViewSale(null)}
          onReturn={(sale) => setReturnSale(sale)}   // ✅ Opens drawer
        />
      )}

      {/* ── Return Drawer ── ✅ NEW */}
      {returnSale && (
        <ReturnDrawer
          sale={returnSale}
          onClose={() => setReturnSale(null)}
          onSuccess={() => { loadAll(); toast.success('Return recorded — sales updated') }}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Sales</h1>
          {loading && <p className="text-outline text-xs mt-0.5">Loading...</p>}
        </div>
        <button type="button" onClick={() => navigate('/sales/new')} className="btn-primary cursor-pointer">
          <span className="material-symbols-outlined text-sm">add</span>New Sale
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Transactions', value: stats.total },
          { label: 'Total Revenue',      value: fmtINR(stats.revenue), teal: true },
          { label: 'Total GST Collected',value: fmtINR(stats.gst),     teal: true },
        ].map(({ label, value, teal }) => (
          <div key={label} className="stat-card">
            <p className={`text-2xl font-bold ${teal ? 'text-primary' : 'text-on-surface'}`}>{value}</p>
            <p className="text-on-surface-variant text-xs mt-1">{label}</p>
          </div>
        ))}
      </div>

      {/* List */}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
            <input className="input-field pl-9" placeholder="Search invoice, customer, mobile..."
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button type="button" onClick={loadAll} className="btn-ghost p-2 cursor-pointer">
            <span className="material-symbols-outlined text-sm">refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="p-12 text-center text-outline text-sm">Loading sales...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-outline text-sm">
            {search ? 'No sales match your search' : 'No sales recorded yet'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Invoice</th><th>Customer</th><th>Date</th>
                  <th>Items</th><th>Total</th><th>Payment</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(sale => {
                  const pays       = sale.payments || []
                  const canReturn  = (sale.items || []).some(i => i.quantity - (i.returnedQty || 0) > 0)
                  return (
                    <tr key={sale.id} className="group cursor-pointer hover:bg-primary/3"
                        onClick={() => setViewSale(sale)}>
                      <td>
                        <p className="text-primary font-mono font-semibold text-xs">{sale.invoiceNo}</p>
                        <span className={`badge ${sale.gstNumber ? 'badge-yellow' : 'badge-cyan'} text-[9px]`}>
                          {sale.gstNumber ? 'B2B' : 'B2C'}
                        </span>
                      </td>
                      <td>
                        <p className="text-on-surface font-medium text-xs">{sale.customerName}</p>
                        <p className="text-outline text-[10px]">{sale.mobileNumber}</p>
                      </td>
                      <td className="text-outline text-xs">
                        {sale.createdAt ? format(new Date(sale.createdAt), 'dd MMM yy HH:mm') : '—'}
                      </td>
                      <td className="text-outline text-xs">{(sale.items || []).length} items</td>
                      <td>
                        <p className="text-on-surface font-bold text-xs">{fmtINR(sale.totalAmount)}</p>
                      </td>
                      <td>
                        {pays.slice(0, 2).map((p, i) => (
                          <span key={i} className="badge badge-blue text-[9px] mr-1">{p.method}</span>
                        ))}
                      </td>
                      <td onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button type="button" onClick={() => triggerPrint(sale, company, 'thermal')}
                            title="Thermal Print"
                            className="p-1.5 rounded hover:bg-primary/10 text-outline hover:text-primary cursor-pointer">
                            <span className="material-symbols-outlined text-sm">receipt</span>
                          </button>
                          {showA4 && (
                            <button type="button" onClick={() => triggerPrint(sale, company, 'a4')}
                              title="A4 Print"
                              className="p-1.5 rounded hover:bg-primary/10 text-outline hover:text-primary cursor-pointer">
                              <span className="material-symbols-outlined text-sm">print</span>
                            </button>
                          )}
                          {canReturn && (
                            <button type="button"
                              onClick={() => setReturnSale(sale)}    // ✅ Opens drawer directly
                              title="Initiate Return"
                              className="p-1.5 rounded hover:bg-orange-400/10 text-outline hover:text-orange-400 cursor-pointer">
                              <span className="material-symbols-outlined text-sm">assignment_return</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
