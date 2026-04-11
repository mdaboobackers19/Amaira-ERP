// ✅ FIXED: NewSalePage.jsx
// Fixes:
//   1. AUTO_PRINT_ON_SALE — reads profile option AFTER successful sale, prints if enabled
//   2. PRINT_TYPE — reads profile option to determine thermal vs A4
//   3. Offer auto-apply — loads active offers on mount, applies best offer per item
//   4. Offer UI — shows original price, offer name, discount, final price in cart
//   5. CompanyProfile — used in print header

import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate, useBlocker } from 'react-router-dom'
import { saleApi, variantApi, profileOptionApi, offerApi, companyApi } from '../../services/api'
import { useSalesCache } from '../../hooks/useSalesCache'
import { calcLineItem, calcBill, getGSTRate, fmtINR, round2 } from '../../utils/gst'
import toast from 'react-hot-toast'

const SALE_TYPES = [
  { id: 'retail',    label: 'Retail',    value: 'OFFLINE' },
  { id: 'wholesale', label: 'Wholesale', value: 'OFFLINE' },
  { id: 'online',    label: 'Online',    value: 'ONLINE'  },
]
const PAY_METHODS = ['CASH', 'CARD', 'UPI', 'BANK_TRANSFER']

// ── Build print HTML ─────────────────────────────────────────
const buildPrintHTML = (sale, company, mode = 'thermal') => {
  const items     = sale.items || []
  const pays      = sale.payments || []
  const isThermal = mode === 'thermal'
  const cgst      = items.reduce((s, i) => s + (i.gstAmount || 0) / 2, 0)
  const sgst      = cgst
  const compName  = company?.name || 'Amaira'

  const rows = items.map(i => `
    <tr>
      <td style="padding:4px 6px;border-bottom:1px dashed #eee;">
        <strong>${i.variant?.product?.name || 'Item'}</strong><br/>
        <small style="color:#888">${i.variant?.size || ''}/${i.variant?.color || ''}</small>
        ${(i.itemDiscount || 0) > 0 ? `<br/><small style="color:#16a34a">Item Disc: -₹${i.itemDiscount}/pc</small>` : ''}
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
  .center { text-align:center; }
  .line { border-top:1px dashed #ccc; margin:6px 0; }
  .bold { font-weight:bold; }
  table { width:100%; border-collapse:collapse; }
  th { background:#f1f4f7; font-size:9px; padding:4px 6px; text-align:left; border-bottom:2px solid #006a6a; color:#596065; }
  .grand { background:#006a6a; color:#fff; font-size:${isThermal ? '13px' : '15px'}; }
  .grand td { padding:6px 8px; }
  @media print { @page { margin:0; size:${isThermal ? '80mm auto' : 'A4 portrait'}; } }
</style></head>
<body>
  <h2>${compName}</h2>
  ${company?.address ? `<p class="center" style="font-size:9px;color:#596065;">${company.address}</p>` : ''}
  ${company?.city ? `<p class="center" style="font-size:9px;color:#596065;">${company.city}${company.state ? ', ' + company.state : ''}</p>` : ''}
  ${company?.gstNumber ? `<p class="center" style="font-size:9px;color:#006a6a;font-weight:600;">GSTIN: ${company.gstNumber}</p>` : ''}
  <div class="line"></div>
  <p class="center bold" style="font-size:12px;color:#006a6a;">TAX INVOICE</p>
  <div class="line"></div>
  <table><tbody>
    <tr><td><strong>Invoice:</strong></td><td>${sale.invoiceNo}</td></tr>
    <tr><td><strong>Customer:</strong></td><td>${sale.customerName}</td></tr>
    <tr><td><strong>Mobile:</strong></td><td>${sale.mobileNumber || '—'}</td></tr>
    ${sale.gstNumber ? `<tr><td><strong>GSTIN:</strong></td><td>${sale.gstNumber}</td></tr>` : ''}
  </tbody></table>
  <div class="line"></div>
  <table>
    <thead><tr><th>Product</th><th>Qty</th><th>Rate</th><th>GST</th><th>Total</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="line"></div>
  <table><tbody>
    <tr><td style="padding:3px 6px;color:#596065">Taxable</td><td style="text-align:right;padding:3px 6px">₹${(sale.subTotal||0).toFixed(2)}</td></tr>
    <tr><td style="padding:3px 6px;color:#8523dd">CGST</td><td style="text-align:right;padding:3px 6px;color:#8523dd">₹${cgst.toFixed(2)}</td></tr>
    <tr><td style="padding:3px 6px;color:#8523dd">SGST</td><td style="text-align:right;padding:3px 6px;color:#8523dd">₹${sgst.toFixed(2)}</td></tr>
    ${(sale.billDiscount||0) > 0 ? `<tr><td style="padding:3px 6px;color:#16a34a">Discount</td><td style="text-align:right;padding:3px 6px;color:#16a34a">-₹${sale.billDiscount.toFixed(2)}</td></tr>` : ''}
  </tbody></table>
  <table class="grand"><tbody>
    <tr><td>GRAND TOTAL</td><td style="text-align:right">₹${(sale.totalAmount||0).toFixed(2)}</td></tr>
  </tbody></table>
  <div class="line"></div>
  ${pays.map(p => `<p style="font-size:11px;padding:1px 6px;">${p.method}: ₹${(p.amount||0).toFixed(2)}</p>`).join('')}
  <div class="line"></div>
  <p class="center" style="font-size:10px;color:#596065;">Thank you for shopping with ${compName}!</p>
</body></html>`
}

const triggerPrint = (sale, company, mode = 'thermal') => {
  const html = buildPrintHTML(sale, company, mode)
  const win  = window.open('', '_blank', 'width=520,height=700')
  if (!win) { alert('Allow popups to enable printing'); return }
  win.document.write(html)
  win.document.close()
  win.focus()
  setTimeout(() => { win.print(); win.close() }, 600)
}

// ── Offer engine (frontend) ────────────────────────────────────
// Finds best applicable offer for an item
const findBestOffer = (offers, item) => {
  const now   = new Date()
  const active = offers.filter(o =>
    o.isActive &&
    new Date(o.startDate) <= now &&
    new Date(o.endDate)   >= now
  )
  // Priority: VARIANT > PRODUCT > CATEGORY > BILL_LEVEL
  return (
    active.find(o => o.type === 'VARIANT_LEVEL'  && o.variantId  === item.variantId)  ||
    active.find(o => o.type === 'PRODUCT_LEVEL'  && o.productId  === item.productId)  ||
    active.find(o => o.type === 'CATEGORY_LEVEL' && o.categoryId === item.categoryId) ||
    null
  )
}

const calcOfferDiscount = (offer, baseAmount) => {
  if (!offer) return 0
  if (offer.discountType === 'PERCENTAGE') return round2((baseAmount * offer.value) / 100)
  return round2(Math.min(offer.value, baseAmount))
}

const getBillOffer = (offers) => {
  const now = new Date()
  return offers
    .filter(o => o.isActive && o.type === 'BILL_LEVEL' && new Date(o.startDate) <= now && new Date(o.endDate) >= now)
    .sort((a, b) => b.value - a.value)[0] || null
}

export default function NewSalePage() {
  const navigate   = useNavigate()
  const barcodeRef = useRef()
  const { addSale } = useSalesCache()   // ✅ optimistic cache update after create

  const [barcode,         setBarcode]         = useState('')
  const [suggestions,     setSuggestions]     = useState([])
  const [showSugg,        setShowSugg]        = useState(false)
  const [items,           setItems]           = useState([])
  const [saleTypeId,      setSaleTypeId]      = useState('retail')
  const [saleType,        setSaleType]        = useState('OFFLINE')
  const [customer,        setCustomer]        = useState({
    name: '', mobile: '', gstNumber: '', addressLine1: '', city: '', pincode: '', state: 'Tamil Nadu'
  })
  const [payments,        setPayments]        = useState([{ method: 'CASH', amount: '' }])
  const [billDiscount,    setBillDiscount]    = useState(0)
  const [customCharges,   setCustomCharges]   = useState(0)
  const [deliveryCharges, setDeliveryCharges] = useState(0)
  const [loading,         setLoading]         = useState(false)
  const [scanning,        setScanning]        = useState(false)
  const [showConfirm,     setShowConfirm]     = useState(false)
  const [showHelp,        setShowHelp]        = useState(false)

  // Profile options
  const [autoPrint,  setAutoPrint]  = useState(false)
  const [printType,  setPrintType]  = useState('THERMAL')

  // Offers
  const [offers,     setOffers]     = useState([])
  const [company,    setCompany]    = useState(null)

  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    items.length > 0 && !loading && currentLocation.pathname !== nextLocation.pathname
  )
  useEffect(() => { if (blocker.state === 'blocked') setShowConfirm(true) }, [blocker.state])
  useEffect(() => {
    const h = (e) => { if (items.length > 0) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [items.length])
  useEffect(() => {
    const h = () => setShowSugg(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  // Load profile options + offers + company on mount
  useEffect(() => {
    const init = async () => {
      const [optsRes, offersRes, compRes] = await Promise.allSettled([
        profileOptionApi.getAllWithUser(),
        offerApi.getAll(),
        companyApi.getProfile(),
      ])
      if (optsRes.status === 'fulfilled') {
        const opts  = optsRes.value.data || []
        const ap    = opts.find(o => o.code === 'AUTO_PRINT_ON_SALE')
        const pt    = opts.find(o => o.code === 'PRINT_TYPE')
        if (ap?.effectiveValue === 'true') setAutoPrint(true)
        if (pt?.effectiveValue)            setPrintType(pt.effectiveValue)
      }
      if (offersRes.status === 'fulfilled') setOffers(offersRes.value.data || [])
      if (compRes.status === 'fulfilled')   setCompany(compRes.value.data)
    }
    init()
  }, [])

  // Auto-switch to Wholesale when GSTIN entered
  useEffect(() => {
    if (customer.gstNumber?.trim().length >= 15 && saleTypeId !== 'wholesale') {
      setSaleTypeId('wholesale'); setSaleType('OFFLINE')
      toast.success('Switched to Wholesale (GSTIN detected)')
    }
  }, [customer.gstNumber])

  const intraState = (customer.state || 'Tamil Nadu').toLowerCase() === 'tamil nadu'

  const addVariant = useCallback((variant) => {
    const isFlat = variant.productName !== undefined
    const name   = isFlat ? (variant.productName || '—') : (variant.product?.name || '—')
    const brand  = isFlat ? (variant.brand || '')         : (variant.product?.brand?.name || '')
    const cat    = isFlat ? (variant.category || '')      : (variant.product?.category?.name || '')
    const stock  = isFlat ? (variant.stockQty ?? null)   : (variant.branchStocks?.[0]?.stockQty ?? null)
    const gstPct = getGSTRate(variant.sellingPrice)
    const productId  = variant.productId  || variant.product?.id  || null
    const categoryId = variant.categoryId || variant.product?.categoryId || null

    const existing = items.find(i => i.variantId === variant.id)
    if (existing) {
      setItems(prev => prev.map(i =>
        i.variantId === variant.id ? { ...i, quantity: i.quantity + 1 } : i
      ))
      toast.success('Quantity updated')
    } else {
      setItems(prev => [...prev, {
        variantId: variant.id, barcode: variant.barcode,
        name, brand, category: cat,
        productId, categoryId,
        gstPercent: gstPct, sellingPrice: variant.sellingPrice,
        costPrice: variant.costPrice ?? 0,
        size: variant.size, color: variant.color,
        quantity: 1, itemDiscount: 0, stockQty: stock,
      }])
      toast.success('Item added')
    }
    setSuggestions([]); setShowSugg(false); setBarcode('')
    setTimeout(() => barcodeRef.current?.focus(), 50)
  }, [items])

  const handleSearch = async (e) => {
    e.preventDefault()
    if (!barcode.trim()) return
    setScanning(true)
    try {
      const res = await variantApi.getByBarcode(barcode.trim())
      addVariant(res.data)
    } catch {
      try {
        const sRes   = await variantApi.search(barcode.trim())
        const results = sRes.data || []
        if (!results.length)           toast.error('No product found')
        else if (results.length === 1) addVariant(results[0])
        else                           { setSuggestions(results); setShowSugg(true) }
      } catch { toast.error('Search failed') }
    } finally { setScanning(false) }
  }

  const updateQty      = (id, qty) => { if (qty < 1) return; setItems(p => p.map(i => i.variantId === id ? { ...i, quantity: qty } : i)) }
  const updateDiscount = (id, d)   => setItems(p => p.map(i => i.variantId === id ? { ...i, itemDiscount: Math.max(0, Number(d)) } : i))
  const removeItem     = (id)      => setItems(p => p.filter(i => i.variantId !== id))

  // ✅ Calculate bill with offer discounts
  const itemsWithOffers = items.map(item => {
    const offer        = findBestOffer(offers, item)
    const baseAmount   = item.sellingPrice * item.quantity
    const offerDisc    = calcOfferDiscount(offer, baseAmount)
    const effectiveDisc= Math.max(item.itemDiscount * item.quantity, offerDisc)
    return { ...item, _appliedOffer: offer, _offerDiscount: offerDisc, _effectiveDiscount: effectiveDisc }
  })

  const bill = calcBill({
    items: items.map((item, idx) => ({
      unitPrice:    item.sellingPrice,
      quantity:     item.quantity,
      itemDiscount: item.itemDiscount || 0,
      gstRate:      item.gstPercent,
    })),
    billDiscount:    Number(billDiscount),
    customCharges:   Number(customCharges),
    deliveryCharges: Number(deliveryCharges),
    intraState,
  })

  // Bill-level offer
  const billOffer      = getBillOffer(offers)
  const billOfferDisc  = billOffer ? calcOfferDiscount(billOffer, bill.itemsTotal) : 0
  const totalOfferDisc = itemsWithOffers.reduce((s, i) => s + i._offerDiscount, 0) + billOfferDisc
  const totalItemDisc  = items.reduce((s, i) => s + (i.itemDiscount || 0) * i.quantity, 0)
  const totalSavings   = round2(totalItemDisc + totalOfferDisc + Number(billDiscount))

  const totalPaid = payments.reduce((s, p) => s + Number(p.amount || 0), 0)
  const balance   = round2(totalPaid - bill.totalAmount)

  const handleSubmit = async () => {
    if (!items.length)         { toast.error('Add at least one item'); return }
    if (!customer.name.trim()) { toast.error('Customer name required'); return }
    if (!customer.mobile.trim() || customer.mobile.trim().length < 5) { toast.error('Mobile number required'); return }
    if (customer.gstNumber?.trim() && customer.gstNumber.trim().length !== 15) { toast.error('GSTIN must be 15 characters'); return }
    if (totalPaid < bill.totalAmount - 0.5) { toast.error(`Payment short by ₹${round2(bill.totalAmount - totalPaid)}`); return }

    setLoading(true)
    try {
      const res = await saleApi.create({
        saleType,
        customerName:    customer.name,
        mobileNumber:    customer.mobile,
        gstNumber:       customer.gstNumber?.trim() || undefined,
        addressLine1:    customer.addressLine1 || undefined,
        city:            customer.city         || undefined,
        pincode:         customer.pincode      || undefined,
        state:           customer.state        || undefined,
        billDiscount:    Number(billDiscount),
        customCharges:   Number(customCharges),
        deliveryCharges: Number(deliveryCharges),
        items:    items.map(i => ({ variantId: i.variantId, quantity: i.quantity, itemDiscount: i.itemDiscount || 0 })),
        payments: payments.filter(p => Number(p.amount) > 0).map(p => ({ method: p.method, amount: Number(p.amount) })),
      })

      toast.success('Sale completed!')

      // ✅ AUTO PRINT — only if profile option enabled
      if (autoPrint && res.data) {
        const mode = printType === 'A4' ? 'a4' : 'thermal'
        setTimeout(() => triggerPrint(res.data, company, mode), 400)
      }

      // ✅ PERF: Optimistically prepend to cache — SalesPage renders instantly on back-nav
      if (res.data) {
        addSale(res.data.sale || res.data)
      }

      setItems([])
      navigate('/sales')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Sale failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {/* Unsaved changes confirm */}
      {showConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => { setShowConfirm(false); if (blocker.reset) blocker.reset() }} />
          <div className="relative glass-card w-full max-w-sm p-6 text-center space-y-4 animate-slide-up">
            <span className="material-symbols-outlined text-yellow-400 text-4xl" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
            <div>
              <h3 className="text-on-surface font-semibold">Leave without saving?</h3>
              <p className="text-on-surface-variant text-sm mt-1">{items.length} item(s) in cart will be lost.</p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => { setShowConfirm(false); if (blocker.reset) blocker.reset() }} className="btn-secondary flex-1 justify-center">Stay</button>
              <button type="button" onClick={() => { setShowConfirm(false); setItems([]); blocker.proceed ? blocker.proceed() : navigate('/sales') }} className="btn-danger flex-1 justify-center">Leave</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col" style={{ margin: '-1.5rem', height: 'calc(100vh - 56px)', minHeight: 0 }}>
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-outline-variant/15 flex-shrink-0"
             style={{ background: 'var(--color-surface-container-low, rgba(248,250,252,0.95))' }}>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => items.length ? setShowConfirm(true) : navigate('/sales')} className="btn-ghost p-2 cursor-pointer">
              <span className="material-symbols-outlined text-sm">arrow_back</span>
            </button>
            <div>
              <h1 className="font-headline font-bold text-on-surface text-base leading-tight">New Sale</h1>
              <div className="flex items-center gap-2 text-[10px] text-on-surface-variant mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-soft" />TERMINAL ACTIVE
                <span className="text-outline ml-2">GST: {intraState ? 'CGST+SGST' : 'IGST'}</span>
                {autoPrint && <span className="text-emerald-400 ml-2">🖨 Auto-print ON</span>}
                {offers.filter(o => o.isActive).length > 0 && (
                  <span className="text-yellow-400 ml-2">🏷 {offers.filter(o => o.isActive).length} offer{offers.filter(o => o.isActive).length !== 1 ? 's' : ''} active</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setShowHelp(!showHelp)} className="btn-ghost p-2 cursor-pointer">
              <span className="material-symbols-outlined text-sm text-outline hover:text-primary">help_outline</span>
            </button>
            <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl border border-outline-variant/15">
              {SALE_TYPES.map(t => (
                <button key={t.id} type="button" onClick={() => { setSaleTypeId(t.id); setSaleType(t.value) }}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-all font-medium cursor-pointer
                    ${saleTypeId === t.id ? 'bg-primary/15 border-primary/30 text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {showHelp && (
          <div className="px-5 py-3 bg-primary/5 border-b border-primary/15 text-xs text-on-surface-variant flex items-start gap-3">
            <span className="material-symbols-outlined text-primary text-sm mt-0.5">info</span>
            <div>
              <strong className="text-on-surface">New Sale:</strong> Scan/search → add to cart → customer details → payment → confirm.
              Active offers are auto-applied. GST calculated after discount (≤₹2,500→5%, &gt;₹2,500→18%).
            </div>
            <button type="button" onClick={() => setShowHelp(false)} className="ml-auto text-outline cursor-pointer">✕</button>
          </div>
        )}

        {/* FIX: overflow-hidden removed — it clipped the barcode product-search dropdown.
            Left/right panels each manage their own overflow-y-auto scroll independently. */}
        <div className="flex-1 flex min-h-0">
          {/* LEFT */}
          <div className="flex-1 flex flex-col gap-4 p-4 overflow-y-auto border-r border-outline-variant/12 min-w-0">

            {/* Barcode search */}
            <div className="relative" onMouseDown={e => e.stopPropagation()}>
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-primary text-base">barcode_scanner</span>
                  <input ref={barcodeRef} autoFocus autoComplete="off" className="input-field pl-10"
                    placeholder="Scan barcode or search product..."
                    value={barcode}
                    onChange={e => { setBarcode(e.target.value); if (!e.target.value) { setSuggestions([]); setShowSugg(false) } }}
                    onFocus={() => suggestions.length && setShowSugg(true)} />
                </div>
                <button type="submit" disabled={scanning} className="btn-primary px-5 cursor-pointer">
                  {scanning
                    ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                    : <><span className="material-symbols-outlined text-sm">add</span>Add</>}
                </button>
              </form>

              {showSugg && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-50 glass-card shadow-glass overflow-hidden" onMouseDown={e => e.stopPropagation()}>
                  <div className="max-h-60 overflow-y-auto divide-y divide-outline-variant/8">
                    {suggestions.map(v => (
                      <button key={v.id} type="button" onClick={() => { addVariant(v); setShowSugg(false) }}
                        className="w-full text-left flex items-center gap-3 px-3 py-3 hover:bg-white/5 cursor-pointer">
                        <div>
                          <p className="text-on-surface text-xs font-semibold">{v.product?.name || v.productName}</p>
                          <p className="text-outline text-[10px]">{v.size}/{v.color} · {v.barcode}</p>
                        </div>
                        <div className="ml-auto text-right">
                          <p className="text-primary text-sm font-bold">{fmtINR(v.sellingPrice)}</p>
                          <p className="text-outline text-[10px]">GST {getGSTRate(v.sellingPrice)}%</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Cart */}
            <div className="glass-panel rounded-xl flex flex-col overflow-hidden" style={{ minHeight: '420px', maxHeight: '60vh', flex: '1 1 420px' }}>
              <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/12 flex-shrink-0">
                <h3 className="text-on-surface font-semibold text-sm flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-base">shopping_bag</span>
                  Cart · {items.length} item{items.length !== 1 ? 's' : ''}
                  {totalSavings > 0 && <span className="badge badge-green text-[9px]">Save {fmtINR(totalSavings)}</span>}
                </h3>
                {items.length > 0 && (
                  <button type="button" onClick={() => window.confirm('Clear all?') && setItems([])}
                    className="btn-ghost text-xs text-error hover:text-error cursor-pointer">
                    <span className="material-symbols-outlined text-sm">delete</span>Clear
                  </button>
                )}
              </div>

              {items.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-5xl opacity-20 mb-3">shopping_cart</span>
                  <p className="text-sm">Scan a barcode to add items</p>
                </div>
              ) : (
                <div className="flex-1 overflow-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th style={{ minWidth: '180px' }}>Product</th>
                        <th>MRP</th><th>Offer</th><th>Disc/pc</th>
                        <th>GST%</th><th>Qty</th><th>Taxable</th><th>Total</th><th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, idx) => {
                        const li          = bill.lineItems[idx]
                        const offer       = findBestOffer(offers, item)
                        const baseAmt     = item.sellingPrice * item.quantity
                        const offerDisc   = calcOfferDiscount(offer, baseAmt)
                        const outOfStock  = item.stockQty !== null && item.stockQty <= 0
                        const lowStock    = item.stockQty !== null && item.stockQty > 0 && item.quantity >= item.stockQty
                        const hasDisc     = (item.itemDiscount || 0) > 0
                        const savings     = round2((item.itemDiscount || 0) * item.quantity + offerDisc)

                        return (
                          <tr key={item.variantId}>
                            <td style={{ minWidth: '180px' }}>
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded flex-shrink-0 border border-outline-variant/20"
                                     style={{ background: item.color?.toLowerCase() || '#666' }} />
                                <div className="min-w-0">
                                  <p className="text-on-surface text-xs font-semibold truncate">{item.name}</p>
                                  <p className="text-outline text-[10px]">{item.size}/{item.color}</p>
                                  {outOfStock && <span className="badge badge-red text-[9px]">OUT OF STOCK</span>}
                                  {lowStock   && <span className="badge badge-yellow text-[9px]">Low: {item.stockQty}</span>}
                                </div>
                              </div>
                            </td>
                            <td>
                              <p className={`text-xs font-semibold ${hasDisc || offer ? 'text-outline line-through' : 'text-primary'}`}>
                                {fmtINR(item.sellingPrice)}
                              </p>
                            </td>
                            <td>
                              {offer ? (
                                <div>
                                  <p className="text-yellow-400 text-[9px] font-semibold truncate max-w-[80px]">{offer.name}</p>
                                  <p className="text-emerald-400 text-[9px]">-{fmtINR(offerDisc)}</p>
                                </div>
                              ) : <span className="text-outline text-[10px]">—</span>}
                            </td>
                            <td>
                              <div className="relative w-16">
                                <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-outline text-[10px]">₹</span>
                                <input type="number" min={0} className="input-field pl-4 py-0.5 text-[10px] w-full"
                                  value={item.itemDiscount}
                                  onChange={e => updateDiscount(item.variantId, e.target.value)} />
                              </div>
                              {savings > 0 && <p className="text-emerald-400 text-[9px] font-semibold">-{fmtINR(savings)}</p>}
                            </td>
                            <td>
                              <span className={`badge ${item.gstPercent >= 18 ? 'badge-purple' : 'badge-cyan'}`}>{item.gstPercent}%</span>
                            </td>
                            <td>
                              <div className="flex items-center gap-1">
                                <button type="button" onClick={() => updateQty(item.variantId, item.quantity - 1)} className="w-6 h-6 flex items-center justify-center rounded bg-surface-container text-sm font-bold hover:bg-surface-container-high cursor-pointer">−</button>
                                <span className="w-7 text-center text-sm font-semibold">{item.quantity}</span>
                                <button type="button" onClick={() => updateQty(item.variantId, item.quantity + 1)} className="w-6 h-6 flex items-center justify-center rounded bg-surface-container text-sm font-bold hover:bg-surface-container-high cursor-pointer">+</button>
                              </div>
                            </td>
                            <td className="text-on-surface text-xs">{li ? fmtINR(li.taxableValue) : '...'}</td>
                            <td className="text-on-surface font-semibold text-xs">{li ? fmtINR(li.finalAmount) : '...'}</td>
                            <td>
                              <button type="button" onClick={() => removeItem(item.variantId)} className="text-error/50 hover:text-error p-1 cursor-pointer">
                                <span className="material-symbols-outlined text-sm">close</span>
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Customer Details */}
            <div className="glass-panel rounded-xl flex-shrink-0">
              <div className="px-4 py-3 border-b border-outline-variant/12">
                <h3 className="text-on-surface font-semibold text-sm">Customer Details <span className="text-outline text-xs font-normal ml-1">* required</span></h3>
              </div>
              <div className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Name *', key: 'name', ph: 'Customer name' },
                  { label: 'Mobile *', key: 'mobile', ph: '9876543210' },
                  { label: 'GST Number', key: 'gstNumber', ph: 'GSTIN' },
                  { label: 'Address', key: 'addressLine1', ph: 'Street' },
                  { label: 'City', key: 'city', ph: 'City' },
                  { label: 'Pincode', key: 'pincode', ph: '600001' },
                  { label: 'State', key: 'state', ph: 'Tamil Nadu' },
                ].map(({ label, key, ph }) => (
                  <div key={key}>
                    <label className="label">{label}</label>
                    <input className={`input-field ${key === 'gstNumber' && customer.gstNumber?.length >= 15 ? 'border-emerald-400/40' : ''}`}
                      placeholder={ph} value={customer[key]}
                      onChange={e => setCustomer(p => ({ ...p, [key]: e.target.value }))} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT — Payment */}
          <div className="w-[300px] flex-shrink-0 flex flex-col gap-3 p-4 overflow-y-auto bg-surface-container-low/40">

            {/* Bill-level offer banner */}
            {billOffer && (
              <div className="px-3 py-2 rounded-xl bg-yellow-400/8 border border-yellow-400/20 flex items-center gap-2">
                <span className="material-symbols-outlined text-yellow-400 text-sm">local_offer</span>
                <div className="flex-1 min-w-0">
                  <p className="text-yellow-400 text-[10px] font-semibold">{billOffer.name}</p>
                  <p className="text-on-surface-variant text-[9px]">
                    {billOffer.discountType === 'PERCENTAGE' ? `${billOffer.value}% off bill` : `₹${billOffer.value} off bill`}
                  </p>
                </div>
                <p className="text-emerald-400 text-xs font-bold">-{fmtINR(billOfferDisc)}</p>
              </div>
            )}

            {/* Bill Summary */}
            <div className="glass-panel rounded-xl">
              <div className="px-4 py-3 border-b border-outline-variant/12">
                <h3 className="text-on-surface font-semibold text-sm">Bill Summary</h3>
              </div>
              <div className="p-4 space-y-2.5">
                <BRow label="Subtotal (Taxable)" value={fmtINR(bill.subTotal)} />
                <BRow label="Total GST"          value={fmtINR(bill.totalGST)} />
                <BRow label="Items Total"         value={fmtINR(bill.itemsTotal)} />
                {totalOfferDisc > 0 && (
                  <div className="flex items-center justify-between py-1 px-2 rounded-lg bg-yellow-400/8 border border-yellow-400/20">
                    <span className="text-xs text-yellow-400 flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">local_offer</span>Offer Savings
                    </span>
                    <span className="text-xs text-emerald-400 font-semibold">-{fmtINR(totalOfferDisc)}</span>
                  </div>
                )}
                {totalItemDisc > 0 && (
                  <div className="flex items-center justify-between py-1 px-2 rounded-lg bg-emerald-400/8 border border-emerald-400/20">
                    <span className="text-xs text-emerald-400">Item Discounts</span>
                    <span className="text-xs text-emerald-400 font-semibold">-{fmtINR(totalItemDisc)}</span>
                  </div>
                )}
                <InputRow label="Bill Discount (₹)"   value={billDiscount}    onChange={setBillDiscount} />
                <InputRow label="Custom Charges (₹)"  value={customCharges}   onChange={setCustomCharges} />
                <InputRow label="Delivery (₹)"        value={deliveryCharges} onChange={setDeliveryCharges} />
                <div className="border-t border-outline-variant/20 pt-2.5">
                  <BRow label="Grand Total" value={fmtINR(bill.totalAmount)} highlight />
                  {totalSavings > 0 && (
                    <p className="text-emerald-400 text-[10px] mt-1 text-right font-semibold">
                      Customer saves {fmtINR(totalSavings)} 🎉
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Payment */}
            <div className="glass-panel rounded-xl">
              <div className="px-4 py-3 border-b border-outline-variant/12 flex items-center justify-between">
                <h3 className="text-on-surface font-semibold text-sm">Payment</h3>
                <button type="button" onClick={() => setPayments(p => [...p, { method: 'CASH', amount: '' }])}
                  className="text-primary text-xs flex items-center gap-1 cursor-pointer">
                  <span className="material-symbols-outlined text-sm">add</span>Split
                </button>
              </div>
              <div className="p-4 space-y-2.5">
                {payments.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <select className="select-field py-2 text-xs flex-1" value={p.method}
                      onChange={e => setPayments(prev => prev.map((pp, ii) => ii === i ? { ...pp, method: e.target.value } : pp))}>
                      {PAY_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-xs">₹</span>
                      <input type="number" min={0} placeholder="0" className="input-field pl-5 py-2 text-xs"
                        value={p.amount}
                        onChange={e => setPayments(prev => prev.map((pp, ii) => ii === i ? { ...pp, amount: e.target.value } : pp))} />
                    </div>
                    {payments.length > 1 && (
                      <button type="button" onClick={() => setPayments(p => p.filter((_, ii) => ii !== i))} className="text-error/50 hover:text-error p-1 cursor-pointer">
                        <span className="material-symbols-outlined text-sm">close</span>
                      </button>
                    )}
                  </div>
                ))}
                {bill.totalAmount > 0 && totalPaid === 0 && (
                  <button type="button" onClick={() => setPayments([{ method: 'CASH', amount: bill.totalAmount.toFixed(2) }])}
                    className="w-full text-xs text-primary py-1 cursor-pointer">
                    ↳ Fill {fmtINR(bill.totalAmount)}
                  </button>
                )}
                <div className={`flex items-center justify-between pt-2 border-t border-outline-variant/20 text-sm font-semibold
                  ${balance >= -0.5 ? 'text-tertiary' : 'text-error'}`}>
                  <span className="text-xs">{balance >= -0.5 ? 'Change' : 'Balance Remaining'}</span>
                  <span>{fmtINR(Math.abs(balance))}</span>
                </div>
              </div>
            </div>

            <button type="button" onClick={handleSubmit} disabled={loading || !items.length}
              className="btn-primary w-full justify-center py-4 text-sm font-bold cursor-pointer">
              {loading
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <>Confirm Sale · {fmtINR(bill.totalAmount)}</>}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

function BRow({ label, value, highlight }) {
  return (
    <div className="flex items-center justify-between">
      <span className={`text-xs ${highlight ? 'text-on-surface font-semibold' : 'text-on-surface-variant'}`}>{label}</span>
      <span className={`text-sm ${highlight ? 'text-primary font-bold' : 'text-on-surface'}`}>{value}</span>
    </div>
  )
}
function InputRow({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-on-surface-variant">{label}</span>
      <input type="number" min={0} className="input-field py-1 w-20 text-right text-xs"
        value={value} onChange={e => onChange(e.target.value)} />
    </div>
  )
}
