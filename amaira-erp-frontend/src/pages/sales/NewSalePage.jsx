import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate, useBlocker } from 'react-router-dom'
import { saleApi, variantApi } from '../../services/api'
import toast from 'react-hot-toast'

const SALE_TYPES = [
  { id:'retail',    label:'Retail',    value:'OFFLINE' },
  { id:'wholesale', label:'Wholesale', value:'OFFLINE' },
  { id:'online',    label:'Online',    value:'ONLINE'  },
]
const PAY_METHODS = ['CASH','CARD','UPI']

/* ══════════════════════════════════════════════════════════
   GST NOTE — matches backend sale_controller.js exactly:
   
   Backend:
     lineTaxable = sellingPrice * qty        (price is GST-EXCLUSIVE)
     gstAmount   = lineTaxable * gstPct / 100
     totalAmount = subTotal + totalGST - billDiscount + custom + delivery
   
   CRITICAL: The barcode endpoint does NOT return gstPercent.
   So after a barcode scan we must fetch the full variant to get gstPercent.
   Until we have the real gstPercent, we show a warning and block confirm.
══════════════════════════════════════════════════════════ */

export default function NewSalePage() {
  const navigate   = useNavigate()
  const barcodeRef = useRef()

  const [barcode,        setBarcode]        = useState('')
  const [suggestions,    setSuggestions]    = useState([])
  const [showSugg,       setShowSugg]       = useState(false)
  const [items,          setItems]          = useState([])
  const [saleTypeId,     setSaleTypeId]     = useState('retail')
  const [saleType,       setSaleType]       = useState('OFFLINE')
  const [customer,       setCustomer]       = useState({ name:'', mobile:'', gstNumber:'', addressLine1:'', city:'', pincode:'', state:'' })
  const [payments,       setPayments]       = useState([{ method:'CASH', amount:'' }])
  const [billDiscount,   setBillDiscount]   = useState(0)
  const [customCharges,  setCustomCharges]  = useState(0)
  const [deliveryCharges,setDeliveryCharges]= useState(0)
  const [loading,        setLoading]        = useState(false)
  const [scanning,       setScanning]       = useState(false)
  const [showConfirm,    setShowConfirm]    = useState(false)

  // Unsaved changes blocker
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    items.length > 0 && !loading && currentLocation.pathname !== nextLocation.pathname
  )
  useEffect(() => {
    if (blocker.state === 'blocked') setShowConfirm(true)
  }, [blocker.state])

  useEffect(() => {
    const h = (e) => { if (items.length > 0) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [items.length])

  // Close suggestions on outside click
  useEffect(() => {
    const h = () => setShowSugg(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  // ── Add variant (handles BOTH flat barcode + nested getAll responses) ──
  const addVariant = useCallback((variant) => {
    const isFlat = variant.productName !== undefined

    // Determine gstPercent — CRITICAL for matching backend
    // Flat (barcode) response has no gstPercent → we need to warn
    const gstPercent = isFlat
      ? null   // unknown — will be fetched or shown as warning
      : (variant.product?.gstPercent ?? null)

    const name     = isFlat ? (variant.productName || '—') : (variant.product?.name || '—')
    const brand    = isFlat ? (variant.brand || '')         : (variant.product?.brand?.name || '')
    const category = isFlat ? (variant.category || '')      : (variant.product?.category?.name || '')
    const hsnCode  = isFlat ? ''                            : (variant.product?.hsnCode || '')
    const stockQty = isFlat ? (variant.stockQty ?? null)   : (variant.branchStocks?.[0]?.stockQty ?? null)

    const existing = items.find(i => i.variantId === variant.id)
    if (existing) {
      setItems(prev => prev.map(i =>
        i.variantId === variant.id ? { ...i, quantity: i.quantity + 1 } : i
      ))
      toast.success('Quantity updated')
    } else {
      setItems(prev => [...prev, {
        variantId: variant.id, barcode: variant.barcode,
        name, brand, category, hsnCode,
        gstPercent,           // null = unknown
        gstLoading: isFlat,   // true = need to fetch gstPercent
        sellingPrice: variant.sellingPrice,
        costPrice:    variant.costPrice ?? 0,
        size:  variant.size, color: variant.color,
        quantity: 1, offerCode: '', stockQty,
      }])
      toast.success('Item added')

      // If flat response (barcode scan), fetch full variant to get gstPercent
      if (isFlat) {
        variantApi.getAll().then(r => {
          const full = r.data.find(v => v.id === variant.id)
          if (full) {
            const gst = full.product?.gstPercent ?? 5
            setItems(prev => prev.map(i =>
              i.variantId === variant.id
                ? { ...i, gstPercent: gst, gstLoading: false }
                : i
            ))
          } else {
            // fallback: use 5% default (same as backend)
            setItems(prev => prev.map(i =>
              i.variantId === variant.id
                ? { ...i, gstPercent: 5, gstLoading: false }
                : i
            ))
          }
        }).catch(() => {
          setItems(prev => prev.map(i =>
            i.variantId === variant.id ? { ...i, gstPercent: 5, gstLoading: false } : i
          ))
        })
      }
    }
    setSuggestions([]); setShowSugg(false); setBarcode('')
    setTimeout(() => barcodeRef.current?.focus(), 50)
  }, [items])

  // ── Barcode search ──
  const handleSearch = async (e) => {
    e.preventDefault()
    if (!barcode.trim()) return
    setScanning(true)
    try {
      const res = await variantApi.getByBarcode(barcode.trim())
      addVariant(res.data)
    } catch {
      // Try search endpoint
      try {
        const sRes = await variantApi.search(barcode.trim())
        const results = sRes.data || []
        if (!results.length)         { toast.error('No product found') }
        else if (results.length===1) { addVariant(results[0]) }
        else                         { setSuggestions(results); setShowSugg(true) }
      } catch {
        // Final fallback: getAll + client filter
        try {
          const aRes = await variantApi.getAll()
          const q = barcode.trim().toLowerCase()
          const results = aRes.data.filter(v =>
            v.barcode?.toLowerCase().includes(q) ||
            v.product?.name?.toLowerCase().includes(q)
          )
          if (!results.length)         { toast.error('No product found') }
          else if (results.length===1) { addVariant(results[0]) }
          else                         { setSuggestions(results); setShowSugg(true) }
        } catch { toast.error('Search failed') }
      }
    } finally { setScanning(false) }
  }

  // ── Item helpers ──
  const updateQty   = (id, qty) => { if (qty<1) return; setItems(p=>p.map(i=>i.variantId===id?{...i,quantity:qty}:i)) }
  const removeItem  = (id) => setItems(p=>p.filter(i=>i.variantId!==id))
  const updateOffer = (id, code) => setItems(p=>p.map(i=>i.variantId===id?{...i,offerCode:code}:i))

  // ── GST calculation — EXACT match to backend ──
  const lineCalc = (item) => {
    const gst       = item.gstPercent ?? 5  // use 5 as fallback same as backend
    const taxable   = item.sellingPrice * item.quantity
    const gstAmt    = (taxable * gst) / 100
    const lineTotal = taxable + gstAmt
    return { taxable, gstAmt, cgst: gstAmt/2, sgst: gstAmt/2, lineTotal, gst }
  }

  const subTotal      = items.reduce((s,i)=>s+i.sellingPrice*i.quantity, 0)
  const totalGST      = items.reduce((s,i)=>s+lineCalc(i).gstAmt, 0)
  const totalCGST     = totalGST/2
  const totalSGST     = totalGST/2
  // ✅ Exact match to backend totalAmount formula
  const grandTotal    = Math.max(0, subTotal + totalGST - Number(billDiscount) + Number(customCharges) + Number(deliveryCharges))
  const totalPaid     = payments.reduce((s,p)=>s+Number(p.amount||0), 0)
  const balance       = totalPaid - grandTotal
  const gstStillLoading = items.some(i => i.gstLoading)

  // ── Submit ──
  const handleSubmit = async () => {
    if (!items.length)                       { toast.error('Add at least one item'); return }
    if (!customer.name?.trim())              { toast.error('Customer name is required'); return }
    if (!customer.mobile?.trim() || customer.mobile.trim().length < 5) { toast.error('Mobile number is required'); return }
    if (gstStillLoading)                     { toast.error('Please wait — fetching GST rates...'); return }
    if (totalPaid < grandTotal - 0.5)        { toast.error('Payment amount is less than total'); return }
    setLoading(true)
    try {
      await saleApi.create({
        saleType,
        customerName:    customer.name,
        mobileNumber:    customer.mobile,
        gstNumber:       customer.gstNumber    || undefined,
        addressLine1:    customer.addressLine1  || undefined,
        city:            customer.city          || undefined,
        pincode:         customer.pincode       || undefined,
        state:           customer.state         || undefined,
        billDiscount:    Number(billDiscount),
        customCharges:   Number(customCharges),
        deliveryCharges: Number(deliveryCharges),
        items: items.map(i => ({ variantId: i.variantId, quantity: i.quantity })),
        payments: payments.filter(p=>Number(p.amount)>0).map(p=>({ method:p.method, amount:Number(p.amount) })),
      })
      setItems([])
      toast.success('Sale created successfully!')
      navigate('/sales')
    } catch (err) { toast.error(err.response?.data?.message || 'Sale failed') }
    finally { setLoading(false) }
  }

  const handleBack = () => {
    if (items.length) setShowConfirm(true)
    else navigate('/sales')
  }

  // ── RENDER ──
  return (
    <>
      {/* Unsaved changes dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => { setShowConfirm(false); if(blocker.reset) blocker.reset() }} />
          <div className="relative glass-card w-full max-w-sm p-6 text-center space-y-4 animate-slide-up">
            <div className="w-12 h-12 rounded-full bg-yellow-400/10 border border-yellow-400/30 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-yellow-400" style={{fontVariationSettings:"'FILL' 1"}}>warning</span>
            </div>
            <div>
              <h3 className="text-on-surface font-semibold text-base">Leave without saving?</h3>
              <p className="text-on-surface-variant text-sm mt-1">{items.length} item(s) in cart will be lost.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => { setShowConfirm(false); if(blocker.reset) blocker.reset() }}
                className="btn-secondary flex-1 justify-center">Stay</button>
              <button onClick={() => { setShowConfirm(false); setItems([]); if(blocker.proceed) { blocker.proceed() } else { navigate('/sales') } }}
                className="btn-danger flex-1 justify-center">Leave anyway</button>
            </div>
          </div>
        </div>
      )}

      {/* Full-screen POS — breaks out of layout padding */}
      <div className="flex flex-col" style={{margin:'-1.5rem', height:'calc(100vh - 56px)', minHeight:0}}>

        {/* Top bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-outline-variant/15 bg-surface-container-low/80 backdrop-blur-md flex-shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={handleBack} className="btn-ghost p-2">
              <span className="material-symbols-outlined text-sm">arrow_back</span>
            </button>
            <div>
              <h1 className="font-headline font-bold text-on-surface text-base leading-tight">New Sale</h1>
              <div className="flex items-center gap-2 text-[10px] text-on-surface-variant mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-soft" />TERMINAL ACTIVE
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse-soft ml-1" />SYNCED
              </div>
            </div>
          </div>

          {/* Sale type selector */}
          <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl border border-outline-variant/15">
            {SALE_TYPES.map(t => (
              <button key={t.id}
                onClick={() => { setSaleTypeId(t.id); setSaleType(t.value) }}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-all font-medium
                  ${saleTypeId===t.id
                    ? 'bg-primary/15 border-primary/30 text-primary'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[10px] text-on-surface-variant">
            <span className="bg-primary/15 text-primary px-2 py-0.5 rounded font-bold uppercase tracking-widest border border-primary/20">F1 Search</span>
            <span className="bg-secondary/15 text-secondary px-2 py-0.5 rounded font-bold uppercase tracking-widest border border-secondary/20">F2 Pay</span>
          </div>
        </div>

        {/* Main grid */}
        <div className="flex-1 flex min-h-0 overflow-hidden">

          {/* LEFT — items */}
          <div className="flex-1 flex flex-col gap-4 p-4 overflow-y-auto border-r border-outline-variant/12 min-w-0">

            {/* Barcode search */}
            <div className="relative" onMouseDown={e=>e.stopPropagation()}>
              <form onSubmit={handleSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-primary text-base">barcode_scanner</span>
                  <input ref={barcodeRef} autoFocus autoComplete="off"
                    className="input-field pl-10"
                    placeholder="Scan Barcode or Search Product (F1)..."
                    value={barcode}
                    onChange={e => { setBarcode(e.target.value); if(!e.target.value){setSuggestions([]); setShowSugg(false)} }}
                    onFocus={() => suggestions.length && setShowSugg(true)}
                  />
                </div>
                <button type="submit" disabled={scanning} className="btn-primary px-5">
                  {scanning
                    ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin"/>
                    : <><span className="material-symbols-outlined text-sm">add</span>Add</>}
                </button>
              </form>

              {/* Suggestions — fixed position over content, not inline */}
              {showSugg && suggestions.length > 0 && (
                <div
                  className="absolute left-0 right-0 top-full mt-1 z-50 glass-card shadow-glass overflow-hidden"
                  onMouseDown={e => e.stopPropagation()}
                >
                  <div className="px-3 py-2 border-b border-outline-variant/12 flex items-center justify-between">
                    <p className="text-on-surface-variant text-[10px] uppercase tracking-wider">
                      {suggestions.length} matches — click to add
                    </p>
                    <button type="button" onClick={() => setShowSugg(false)}
                      className="text-on-surface-variant hover:text-on-surface text-xs">✕</button>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-outline-variant/8">
                    {suggestions.map(v => (
                      <button key={v.id} type="button"
                        onClick={() => { addVariant(v); setShowSugg(false) }}
                        className="w-full text-left flex items-center gap-3 px-3 py-3 hover:bg-white/5 transition-colors">
                        <div className="w-8 h-8 rounded-lg border border-outline-variant/20 flex-shrink-0"
                             style={{background: v.color?.toLowerCase()}} />
                        <div className="flex-1 min-w-0">
                          <p className="text-on-surface text-xs font-semibold truncate">{v.product?.name || v.productName}</p>
                          <p className="text-on-surface-variant text-[10px] mt-0.5">
                            {v.product?.brand?.name || v.brand} · {v.size} / {v.color}
                          </p>
                          <p className="text-outline text-[10px] font-mono">{v.barcode}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-primary text-sm font-bold">₹{v.sellingPrice?.toLocaleString('en-IN')}</p>
                          <p className="text-on-surface-variant text-[10px]">+ GST</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Cart table */}
            <div className="glass-panel rounded-xl flex-1 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/12">
                <h3 className="text-on-surface font-semibold text-sm flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-base">shopping_bag</span>
                  Cart · {items.length} item{items.length!==1?'s':''}
                </h3>
                {items.length>0 && (
                  <button onClick={() => window.confirm('Clear all items?') && setItems([])}
                    className="btn-ghost text-xs text-error hover:text-error">
                    <span className="material-symbols-outlined text-sm">delete</span>Clear
                  </button>
                )}
              </div>

              {items.length===0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-5xl opacity-20 mb-3">shopping_cart</span>
                  <p className="text-sm">Scan a barcode to add items</p>
                </div>
              ) : (
                <div className="flex-1 overflow-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th style={{minWidth:'200px'}}>Product</th>
                        <th>HSN</th><th>GST%</th><th>Unit Price</th>
                        <th>Qty</th><th>Base</th><th>GST Amt</th><th>Line Total</th>
                        <th>Offer</th><th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(item => {
                        const c = lineCalc(item)
                        const outOfStock  = item.stockQty !== null && item.stockQty <= 0
                        const lowStock    = item.stockQty !== null && item.stockQty > 0 && item.quantity >= item.stockQty
                        return (
                          <tr key={item.variantId}>
                            <td style={{minWidth:'200px'}}>
                              <div className="flex items-start gap-2.5">
                                <div className="relative flex-shrink-0">
                                  <div className="w-8 h-8 rounded-lg border border-outline-variant/20 mt-0.5"
                                       style={{background:item.color?.toLowerCase()}} />
                                  {outOfStock && (
                                    <div className="absolute -top-1 -right-1 w-4 h-4 bg-error rounded-full flex items-center justify-center">
                                      <span className="text-white text-[8px] font-bold">!</span>
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="text-on-surface text-xs font-semibold">{item.name}</p>
                                    {item.gstLoading && <span className="badge badge-yellow text-[9px]">⟳ GST</span>}
                                    {outOfStock && <span className="badge badge-red text-[9px]">⚠ OUT OF STOCK</span>}
                                    {lowStock   && <span className="badge badge-yellow text-[9px]">⚠ Only {item.stockQty} left</span>}
                                  </div>
                                  <p className="text-on-surface-variant text-[10px] mt-0.5">{item.brand} · {item.size} / {item.color}</p>
                                  <p className="text-outline text-[10px] font-mono">{item.barcode}</p>
                                </div>
                              </div>
                            </td>
                            <td><span className="font-mono text-[10px] bg-surface-container px-1.5 py-0.5 rounded text-on-surface-variant">{item.hsnCode||'—'}</span></td>
                            <td>
                              {item.gstLoading
                                ? <span className="text-on-surface-variant text-xs">...</span>
                                : <span className="badge badge-cyan">{item.gstPercent??5}%</span>}
                            </td>
                            <td className="text-primary font-semibold text-xs">₹{item.sellingPrice.toLocaleString('en-IN')}</td>
                            <td>
                              <div className="flex items-center gap-1">
                                <button onClick={() => updateQty(item.variantId,item.quantity-1)}
                                  className="w-6 h-6 flex items-center justify-center rounded bg-surface-container hover:bg-surface-container-high text-on-surface text-sm font-bold transition-colors">−</button>
                                <span className="w-7 text-center text-on-surface text-sm font-semibold">{item.quantity}</span>
                                <button onClick={() => updateQty(item.variantId,item.quantity+1)}
                                  className="w-6 h-6 flex items-center justify-center rounded bg-surface-container hover:bg-surface-container-high text-on-surface text-sm font-bold transition-colors">+</button>
                              </div>
                            </td>
                            <td className="text-on-surface text-xs">₹{c.taxable.toFixed(2)}</td>
                            <td>
                              <p className="text-tertiary text-xs">₹{c.gstAmt.toFixed(2)}</p>
                              <p className="text-outline text-[9px]">C+S ₹{c.cgst.toFixed(2)}</p>
                            </td>
                            <td className="text-on-surface font-semibold text-xs">₹{c.lineTotal.toFixed(2)}</td>
                            <td>
                              <div className="flex items-center gap-1">
                                <span className="material-symbols-outlined text-outline text-xs">local_offer</span>
                                <input className="input-field py-0.5 px-1.5 text-[10px] w-16"
                                  placeholder="CODE" value={item.offerCode}
                                  onChange={e=>updateOffer(item.variantId,e.target.value.toUpperCase())} />
                              </div>
                            </td>
                            <td>
                              <button onClick={()=>removeItem(item.variantId)} className="text-error/50 hover:text-error transition-colors p-1">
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

            {/* Customer */}
            <div className="glass-panel rounded-xl">
              <div className="px-4 py-3 border-b border-outline-variant/12">
                <h3 className="text-on-surface font-semibold text-sm">Customer Details
                  <span className="text-on-surface-variant text-xs font-normal ml-2">* Name & Mobile required</span>
                </h3>
              </div>
              <div className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label:'Name *',         key:'name',        placeholder:'Customer name' },
                  { label:'Mobile *',        key:'mobile',      placeholder:'Mobile number' },
                  { label:'GST Number',      key:'gstNumber',   placeholder:'GSTIN (B2B)' },
                  { label:'Address',         key:'addressLine1',placeholder:'Street / Flat no.' },
                  { label:'City',            key:'city',        placeholder:'City' },
                  { label:'Pincode',         key:'pincode',     placeholder:'600001' },
                  { label:'State',           key:'state',       placeholder:'Tamil Nadu' },
                ].map(({ label, key, placeholder }) => (
                  <div key={key}>
                    <label className="label">{label}</label>
                    <input className="input-field" placeholder={placeholder}
                      value={customer[key]}
                      onChange={e=>setCustomer(p=>({...p,[key]:e.target.value}))} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT — payment panel */}
          <div className="w-[320px] flex-shrink-0 flex flex-col gap-3 p-4 overflow-y-auto bg-surface-container-low/40">

            {/* GST breakup */}
            {items.length > 0 && (
              <div className="glass-panel rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-outline-variant/12">
                  <h3 className="text-on-surface font-semibold text-xs flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-primary text-sm">receipt</span>
                    GST Breakup
                  </h3>
                </div>
                <table className="w-full text-[10px]">
                  <thead>
                    <tr className="border-b border-outline-variant/10 bg-surface-container/40">
                      <th className="px-3 py-1.5 text-left text-outline">Item</th>
                      <th className="px-2 py-1.5 text-right text-outline">Base</th>
                      <th className="px-2 py-1.5 text-right text-outline">CGST</th>
                      <th className="px-2 py-1.5 text-right text-outline">SGST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => {
                      const c = lineCalc(item)
                      return (
                        <tr key={item.variantId} className="border-t border-outline-variant/8">
                          <td className="px-3 py-1.5 text-on-surface-variant truncate max-w-[80px]">{item.name} ×{item.quantity}</td>
                          <td className="px-2 py-1.5 text-right text-on-surface">₹{c.taxable.toFixed(0)}</td>
                          <td className="px-2 py-1.5 text-right text-primary">₹{c.cgst.toFixed(2)}</td>
                          <td className="px-2 py-1.5 text-right text-primary">₹{c.sgst.toFixed(2)}</td>
                        </tr>
                      )
                    })}
                    <tr className="border-t-2 border-outline-variant/20 bg-surface-container/40 font-semibold">
                      <td className="px-3 py-1.5 text-on-surface">Total</td>
                      <td className="px-2 py-1.5 text-right text-on-surface">₹{subTotal.toFixed(0)}</td>
                      <td className="px-2 py-1.5 text-right text-primary">₹{totalCGST.toFixed(2)}</td>
                      <td className="px-2 py-1.5 text-right text-primary">₹{totalSGST.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Bill summary */}
            <div className="glass-panel rounded-xl">
              <div className="px-4 py-3 border-b border-outline-variant/12">
                <h3 className="text-on-surface font-semibold text-sm">Bill Summary</h3>
              </div>
              <div className="p-4 space-y-2.5">
                <BRow label="Taxable (Base)"  value={`₹${subTotal.toFixed(2)}`} />
                <BRow label="CGST"            value={`₹${totalCGST.toFixed(2)}`} accent />
                <BRow label="SGST"            value={`₹${totalSGST.toFixed(2)}`} accent />
                <BRow label="Total GST"       value={`₹${totalGST.toFixed(2)}`} />
                <InputRow label="Bill Discount" value={billDiscount} onChange={setBillDiscount} />
                <InputRow label="Custom Charges" value={customCharges} onChange={setCustomCharges} />
                <InputRow label="Delivery Charges" value={deliveryCharges} onChange={setDeliveryCharges} />
                <div className="border-t border-outline-variant/20 pt-2.5">
                  <BRow label="Grand Total" value={`₹${grandTotal.toFixed(2)}`} highlight />
                </div>
              </div>
            </div>

            {/* Payment */}
            <div className="glass-panel rounded-xl">
              <div className="px-4 py-3 border-b border-outline-variant/12 flex items-center justify-between">
                <h3 className="text-on-surface font-semibold text-sm">Payment</h3>
                <button onClick={()=>setPayments(p=>[...p,{method:'CASH',amount:''}])}
                  className="text-primary hover:text-primary-dim text-xs flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm">add</span>Split
                </button>
              </div>
              <div className="p-4 space-y-2.5">
                {payments.map((p,i) => (
                  <div key={i} className="flex items-center gap-2">
                    <select className="select-field py-2 text-xs flex-1"
                      value={p.method}
                      onChange={e=>setPayments(prev=>prev.map((pp,ii)=>ii===i?{...pp,method:e.target.value}:pp))}>
                      {PAY_METHODS.map(m=><option key={m} value={m}>{m}</option>)}
                    </select>
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-xs">₹</span>
                      <input type="number" min={0} placeholder="0" className="input-field pl-5 py-2 text-xs"
                        value={p.amount}
                        onChange={e=>setPayments(prev=>prev.map((pp,ii)=>ii===i?{...pp,amount:e.target.value}:pp))} />
                    </div>
                    {payments.length>1 && (
                      <button onClick={()=>setPayments(p=>p.filter((_,ii)=>ii!==i))} className="text-error/50 hover:text-error p-1">
                        <span className="material-symbols-outlined text-sm">close</span>
                      </button>
                    )}
                  </div>
                ))}

                {grandTotal > 0 && totalPaid === 0 && (
                  <button onClick={() => setPayments([{ method:'CASH', amount: grandTotal.toFixed(2) }])}
                    className="w-full text-xs text-primary hover:text-primary-dim py-1 transition-colors">
                    ↳ Fill exact amount ₹{grandTotal.toFixed(2)}
                  </button>
                )}

                <div className={`flex items-center justify-between pt-2 border-t border-outline-variant/20 text-sm font-semibold
                  ${balance >= -0.5 ? 'text-tertiary' : 'text-error'}`}>
                  <span className="text-xs">{balance >= -0.5 ? 'Change to Return' : 'Balance Remaining'}</span>
                  <span>₹{Math.abs(balance).toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Confirm button */}
            {gstStillLoading && (
              <div className="text-center text-yellow-400 text-xs flex items-center justify-center gap-1">
                <span className="material-symbols-outlined text-sm animate-spin">refresh</span>
                Fetching GST rates...
              </div>
            )}
            <button onClick={handleSubmit} disabled={loading || !items.length || gstStillLoading}
              className="btn-primary w-full justify-center py-4 text-sm font-bold">
              {loading
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin"/>
                : <>Confirm Sale · ₹{grandTotal.toFixed(2)}</>}
            </button>

            <p className="text-center text-outline text-[10px] uppercase tracking-wider">
              ESC: Cancel · F2: Confirm · F4: Reprint
            </p>
          </div>
        </div>
      </div>
    </>
  )
}

function BRow({ label, value, highlight, accent }) {
  return (
    <div className="flex items-center justify-between">
      <span className={`text-xs ${highlight ? 'text-on-surface font-semibold' : 'text-on-surface-variant'}`}>{label}</span>
      <span className={`text-sm ${highlight ? 'text-primary font-bold font-headline' : accent ? 'text-tertiary/80' : 'text-on-surface'}`}>{value}</span>
    </div>
  )
}

function InputRow({ label, value, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-on-surface-variant">{label}</span>
      <div className="flex items-center gap-1">
        <span className="text-outline text-xs">₹</span>
        <input type="number" min={0} className="input-field py-1 w-20 text-right text-xs"
          value={value} onChange={e=>onChange(e.target.value)} />
      </div>
    </div>
  )
}
