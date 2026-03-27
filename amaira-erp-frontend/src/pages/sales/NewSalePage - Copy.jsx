import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { saleApi, variantApi } from '../../services/api'
import { Search, Plus, Trash2, ArrowLeft, ShoppingBag, CreditCard, Banknote, Smartphone } from 'lucide-react'
import toast from 'react-hot-toast'

//const SALE_TYPES = ['RETAIL', 'WHOLESALE', 'ONLINE']
const SALE_TYPES = [
  { label: 'Retail', value: 'OFFLINE' },
  { label: 'Wholesale', value: 'OFFLINE' }, 
  { label: 'Online', value: 'ONLINE' }
]
const PAYMENT_METHODS = [
  { key: 'CASH', icon: Banknote, label: 'Cash' },
  { key: 'CARD', icon: CreditCard, label: 'Card' },
  { key: 'UPI', icon: Smartphone, label: 'UPI' },
]

export default function NewSalePage() {
  const navigate = useNavigate()
  const barcodeRef = useRef()

  const [barcode, setBarcode] = useState('')
  const [items, setItems] = useState([])
  const [saleType, setSaleType] = useState('OFFLINE')
  const [customer, setCustomer] = useState({ name: '', mobile: '', gstNumber: '' })
  const [payments, setPayments] = useState([{ method: 'CASH', amount: '' }])
  const [billDiscount, setBillDiscount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [scanning, setScanning] = useState(false)

  // ─── Barcode Lookup ───────────────────────────────────────────
const handleBarcodeSearch = async (e) => {
  e.preventDefault()
  if (!barcode.trim()) return

  setScanning(true)

  try {
    // ✅ Exact barcode
    const res = await variantApi.getByBarcode(barcode.trim())
    const variant = res.data

    const existing = items.find(i => i.variantId === variant.id)

    if (existing) {
      setItems(prev => prev.map(i =>
        i.variantId === variant.id
          ? { ...i, quantity: i.quantity + 1 }
          : i
      ))
      toast.success('Quantity updated')
    } else {
      setItems(prev => [...prev, {
		variantId: variant.id,
		barcode: variant.barcode,
		
		// ✅ MAIN NAME (what you asked)
		name: `${variant.brand} ${variant.productName} ${variant.size} ${variant.color}`,
		
		// ✅ SUB TEXT (extra details)
		subText: `${variant.category} • GST ${variant.gstPercent ?? 5}%`,
		
		sellingPrice: variant.sellingPrice,
		quantity: 1,
		offerCode: '',
		}])
      toast.success('Item added')
    }

    setBarcode('')
    barcodeRef.current?.focus()

  } catch {
    // 🔥 Fallback search (NEW LOGIC)
    try {
      const searchRes = await api.get(`/variants/search?q=${barcode}`)
	  //const searchRes = await variantApi.getAll() // OR your search API if added
      const results = searchRes.data.filter(v =>
        v.barcode.toLowerCase().includes(barcode.trim().toLowerCase()) ||
        v.product?.name?.toLowerCase().includes(barcode.trim().toLowerCase())
      )

      if (results.length === 0) {
        toast.error('Product not found')
      } else if (results.length === 1) {
        // ✅ Auto add if single match
        const variant = results[0]

        const existing = items.find(i => i.variantId === variant.id)

        if (existing) {
          setItems(prev => prev.map(i =>
            i.variantId === variant.id
              ? { ...i, quantity: i.quantity + 1 }
              : i
          ))
          toast.success('Quantity updated')
        } else {
          setItems(prev => [...prev, {
            variantId: variant.id,
            barcode: variant.barcode,
            name: `${variant.product?.name} — ${variant.size} / ${variant.color}`,
            sellingPrice: variant.sellingPrice,
            quantity: 1,
            offerCode: '',
          }])
          toast.success('Item added')
        }

        setBarcode('')
        barcodeRef.current?.focus()

      } else {
        // 🔥 Multiple matches
        toast('Multiple matches found. Type more specific barcode')
		setSearchResults(results)
      }

    } catch {
      toast.error('Search failed')
    }
  } finally {
    setScanning(false)
  }
  
}
const [searchResults, setSearchResults] = useState([])
<div className="card-body py-4">
  <form onSubmit={handleBarcodeSearch} className="flex gap-2">
    ...
  </form>

  {/* ✅ SEARCH DROPDOWN HERE */}
  {searchResults.length > 0 && (
    <div className="bg-surface-2 border border-surface-3 rounded mt-2 max-h-60 overflow-auto">
      {searchResults.map(v => (
        <div
          key={v.id}
          onClick={() => {
            setSearchResults([])

            setItems(prev => [...prev, {
              variantId: v.id,
              barcode: v.barcode,

              name: `${v.product?.brand?.brandCode || ''} ${v.product?.name} ${v.size} ${v.color}`,
              subText: `${v.product?.category?.name} • GST ${v.product?.gstPercent ?? 5}%`,

              sellingPrice: v.sellingPrice,
              quantity: 1,
            }])
          }}
          className="p-2 hover:bg-surface-3 cursor-pointer text-xs"
        >
          {v.product?.name} — {v.size}/{v.color}
        </div>
      ))}
    </div>
  )}
</div>
  // ─── Item Helpers ─────────────────────────────────────────────
  const updateQty = (variantId, qty) => {
    if (qty < 1) return
    setItems(prev => prev.map(i => i.variantId === variantId ? { ...i, quantity: qty } : i))
  }

  const removeItem = (variantId) =>
    setItems(prev => prev.filter(i => i.variantId !== variantId))

  // ─── Calculations ─────────────────────────────────────────────
  const subTotal = items.reduce((s, i) => s + i.sellingPrice * i.quantity, 0)
  const gstAmount = items.reduce((sum, item) => {
	const gstPercent = item.gstPercent ?? 5
	return sum + (item.sellingPrice * item.quantity * gstPercent) / 100
	}, 0)

	const lineTaxable = variant.sellingPrice * item.quantity;
	const gstAmount = (lineTaxable * gstPercent) / 100;

  const grandTotal = Math.max(0, subTotal + gstAmount - Number(billDiscount))
  const totalPaid = payments.reduce((s, p) => s + Number(p.amount || 0), 0)
  const balance = totalPaid - grandTotal

  // ─── Submit ───────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (items.length === 0) { toast.error('Add at least one item'); return }
    if (totalPaid < grandTotal) { toast.error('Payment amount is less than total'); return }

    setLoading(true)
    try {
      const payload = {
        saleType,
        customerName: customer.name || undefined,
        mobileNumber: customer.mobile || undefined,
        gstNumber: customer.gstNumber || undefined,
        billDiscount: Number(billDiscount),
        items: items.map(i => ({
          variantId: i.variantId,
          quantity: i.quantity,
          sellingPrice: i.sellingPrice,
          offerCode: i.offerCode || undefined,
        })),
        payments: payments
          .filter(p => Number(p.amount) > 0)
          .map(p => ({ method: p.method, amount: Number(p.amount) })),
      }
      await saleApi.create(payload)
      toast.success('Sale created successfully!')
      navigate('/sales')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Sale failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <div className="flex items-center gap-4 page-header">
        <button onClick={() => navigate('/sales')} className="btn-ghost p-2">
          <ArrowLeft size={16} />
        </button>
        <div>
          <h1 className="page-title">New Sale</h1>
          <p className="page-subtitle">Scan barcode or search to add items</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
			{SALE_TYPES.map((t, index) => (
			<button
				key={index}   // ✅ safe (since values repeat)
				onClick={() => setSaleType(t.value)}
				className={`text-xs px-3 py-1.5 rounded-lg border transition-all
				${saleType === t.value
					? 'bg-brand-500/20 border-brand-500/50 text-brand-300'
					: 'border-surface-3 text-ink-muted hover:border-surface-4'}`}
			>
				{t.label}   {/* ✅ FIX */}
			</button>
			))
			}
		  
		  
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* ── Left: Items ── */}
        <div className="lg:col-span-3 space-y-4">
          {/* Barcode Scanner */}
          <div className="card">
            <div className="card-body py-4">
              <form onSubmit={handleBarcodeSearch} className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                  <input
                    ref={barcodeRef}
                    className="input-field pl-9"
                    placeholder="Scan barcode or type and press Enter..."
                    value={barcode}
                    onChange={e => setBarcode(e.target.value)}
                    autoFocus
                  />
                </div>
                <button type="submit" disabled={scanning} className="btn-primary">
                  {scanning
                    ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    : <><Plus size={14} /> Add</>}
                </button>
              </form>
            </div>
          </div>

          {/* Items Table */}
          <div className="card">
            <div className="card-header flex items-center justify-between">
              <h3 className="text-ink font-medium text-sm flex items-center gap-2">
                <ShoppingBag size={14} className="text-brand-400" />
                Items ({items.length})
              </h3>
            </div>
            {items.length === 0 ? (
              <div className="py-12 text-center text-ink-faint text-sm">
                <ShoppingBag size={32} className="mx-auto mb-3 opacity-20" />
                Scan a barcode to add items
              </div>
            ) : (
              <div className="table-container rounded-none border-0">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Price</th>
                      <th>Qty</th>
                      <th>Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => (
                      <tr key={item.variantId}>
                        <td>
							<p className="primary-text text-xs">{item.name}</p>
								<p className="text-ink-faint text-[10px]">
								{item.subText}
								</p>
								<p className="text-ink-faint text-[10px] font-mono">
								{item.barcode}
								</p>
							<p className="text-[10px] text-ink-faint">{item.subText}</p> 
							<p className="text-ink-faint text-[10px] font-mono">{item.barcode}</p>
						</td>
                        <td className="text-brand-400">₹{item.sellingPrice.toLocaleString('en-IN')}</td>
                        <td>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => updateQty(item.variantId, item.quantity - 1)}
                              className="w-6 h-6 flex items-center justify-center rounded bg-surface-3 hover:bg-surface-4 text-ink text-xs">
                              −
                            </button>
                            <span className="w-8 text-center text-ink text-sm">{item.quantity}</span>
                            <button
                              onClick={() => updateQty(item.variantId, item.quantity + 1)}
                              className="w-6 h-6 flex items-center justify-center rounded bg-surface-3 hover:bg-surface-4 text-ink text-xs">
                              +
                            </button>
                          </div>
                        </td>
                        <td className="primary-text">₹{(item.sellingPrice * item.quantity).toLocaleString('en-IN')}</td>
                        <td>
                          <button onClick={() => removeItem(item.variantId)} className="text-red-500/60 hover:text-red-400 transition-colors p-1">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Customer Info */}
          <div className="card">
            <div className="card-header">
              <h3 className="text-ink font-medium text-sm">Customer Details <span className="text-ink-faint">(optional)</span></h3>
            </div>
            <div className="card-body grid grid-cols-3 gap-3">
              <div>
                <label className="label">Name</label>
                <input className="input-field" placeholder="Customer name"
                  value={customer.name} onChange={e => setCustomer(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div>
                <label className="label">Mobile</label>
                <input className="input-field" placeholder="10-digit mobile"
                  value={customer.mobile} onChange={e => setCustomer(p => ({ ...p, mobile: e.target.value }))} />
              </div>
              <div>
                <label className="label">GST Number</label>
                <input className="input-field" placeholder="GSTIN (B2B)"
                  value={customer.gstNumber} onChange={e => setCustomer(p => ({ ...p, gstNumber: e.target.value }))} />
              </div>
            </div>
          </div>
        </div>

        {/* ── Right: Payment ── */}
        <div className="lg:col-span-2 space-y-4">
          {/* Bill Summary */}
          <div className="card">
            <div className="card-header">
              <h3 className="text-ink font-medium text-sm">Bill Summary</h3>
            </div>
            <div className="card-body space-y-3">
              <BillRow label="Sub Total" value={`₹${subTotal.toLocaleString('en-IN')}`} />
              <div className="flex items-center justify-between">
                <span className="text-ink-faint text-xs">Bill Discount</span>
                <div className="flex items-center gap-1">
                  <span className="text-ink-faint text-xs">₹</span>
                  <input
                    type="number"
                    className="input-field py-1 w-24 text-right text-xs"
                    value={billDiscount}
                    min={0}
                    onChange={e => setBillDiscount(e.target.value)}
                  />
                </div>
              </div>
              <div className="border-t border-surface-3 pt-3">
                <BillRow
                  label="Grand Total"
                  value={`₹${grandTotal.toLocaleString('en-IN')}`}
                  highlight
                />
              </div>
            </div>
          </div>

          {/* Payment Methods */}
          <div className="card">
            <div className="card-header flex items-center justify-between">
              <h3 className="text-ink font-medium text-sm">Payment</h3>
              <button
                onClick={() => setPayments(p => [...p, { method: 'CASH', amount: '' }])}
                className="text-brand-400 hover:text-brand-300 text-xs flex items-center gap-1">
                <Plus size={11} /> Split
              </button>
            </div>
            <div className="card-body space-y-3">
              {payments.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select
                    className="select-field py-2 text-xs flex-1"
                    value={p.method}
                    onChange={e => setPayments(prev => prev.map((pp, ii) => ii === i ? { ...pp, method: e.target.value } : pp))}>
                    {PAYMENT_METHODS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
                  </select>
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint text-xs">₹</span>
                    <input
                      type="number"
                      className="input-field pl-6 py-2 text-xs"
                      placeholder="0"
                      value={p.amount}
                      onChange={e => setPayments(prev => prev.map((pp, ii) => ii === i ? { ...pp, amount: e.target.value } : pp))}
                    />
                  </div>
                  {payments.length > 1 && (
                    <button onClick={() => setPayments(prev => prev.filter((_, ii) => ii !== i))}
                      className="text-red-500/60 hover:text-red-400 p-1">
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}

              {/* Balance */}
              <div className={`flex items-center justify-between pt-2 border-t border-surface-3 text-sm font-medium
                ${balance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                <span className="text-xs">{balance >= 0 ? 'Change' : 'Remaining'}</span>
                <span>₹{Math.abs(balance).toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={loading || items.length === 0}
            className="btn-primary w-full justify-center py-3">
            {loading
              ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <>Confirm Sale · ₹{grandTotal.toLocaleString('en-IN')}</>}
          </button>
        </div>
      </div>
    </div>
  )
}

function BillRow({ label, value, highlight }) {
  return (
    <div className="flex items-center justify-between">
      <span className={`text-xs ${highlight ? 'text-ink font-semibold' : 'text-ink-faint'}`}>{label}</span>
      <span className={`text-sm ${highlight ? 'text-brand-400 font-bold font-display' : 'text-ink'}`}>{value}</span>
    </div>
  )
}
