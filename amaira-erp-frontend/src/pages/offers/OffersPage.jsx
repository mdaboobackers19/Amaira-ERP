import { useEffect, useState } from 'react'
import { offerApi, categoryApi } from '../../services/api'
import toast from 'react-hot-toast'

export default function OffersPage() {
  const [performance, setPerformance] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ code:'', description:'', discountType:'PERCENTAGE', discountValue:'', minPurchase:'', maxDiscount:'', validFrom:'', validUntil:'', categoryId:'' })
  const [submitting, setSubmitting] = useState(false)

  useEffect(()=>{
    Promise.allSettled([offerApi.getPerformance(), categoryApi.getAll()])
      .then(([p,c])=>{ if(p.status==='fulfilled') setPerformance(Array.isArray(p.value.data)?p.value.data:[]); if(c.status==='fulfilled') setCategories(c.value.data) })
      .finally(()=>setLoading(false))
  },[])

  const handleSubmit = async () => {
    if (!form.code||!form.discountValue) { toast.error('Code and value required'); return }
    setSubmitting(true)
    try {
      await offerApi.create({...form,discountValue:Number(form.discountValue),minPurchase:form.minPurchase?Number(form.minPurchase):undefined,maxDiscount:form.maxDiscount?Number(form.maxDiscount):undefined,categoryId:form.categoryId||undefined})
      toast.success('Offer created!'); setShow(false)
    } catch(e) { toast.error(e.response?.data?.message||'Failed') }
    finally { setSubmitting(false) }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div><h1 className="page-title">Offers & Campaigns</h1><p className="page-subtitle">Create discount codes and track performance</p></div>
        <button onClick={()=>setShow(!show)} className="btn-primary"><span className="material-symbols-outlined text-base">add</span>{show?'Cancel':'New Offer'}</button>
      </div>
      {show && (
        <div className="glass-card p-6 animate-slide-up">
          <h3 className="font-bold text-on-surface mb-5">Create New Offer</h3>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className="label">Offer Code</label><input className="input-field font-mono" placeholder="SAVE20" value={form.code} onChange={e=>setForm(p=>({...p,code:e.target.value.toUpperCase()}))} /></div>
            <div><label className="label">Discount Type</label><select className="select-field" value={form.discountType} onChange={e=>setForm(p=>({...p,discountType:e.target.value}))}><option value="PERCENTAGE">Percentage (%)</option><option value="FLAT">Flat (₹)</option></select></div>
            <div><label className="label">Value {form.discountType==='PERCENTAGE'?'(%)':'(₹)'}</label><input type="number" className="input-field" value={form.discountValue} onChange={e=>setForm(p=>({...p,discountValue:e.target.value}))} /></div>
            <div><label className="label">Min Purchase (₹)</label><input type="number" className="input-field" placeholder="Optional" value={form.minPurchase} onChange={e=>setForm(p=>({...p,minPurchase:e.target.value}))} /></div>
            <div><label className="label">Valid From</label><input type="date" className="input-field" value={form.validFrom} onChange={e=>setForm(p=>({...p,validFrom:e.target.value}))} /></div>
            <div><label className="label">Valid Until</label><input type="date" className="input-field" value={form.validUntil} onChange={e=>setForm(p=>({...p,validUntil:e.target.value}))} /></div>
            <div className="lg:col-span-3"><label className="label">Description</label><input className="input-field" placeholder="Short description" value={form.description} onChange={e=>setForm(p=>({...p,description:e.target.value}))} /></div>
          </div>
          <div className="flex gap-3 mt-4"><button onClick={()=>setShow(false)} className="btn-secondary">Cancel</button><button onClick={handleSubmit} disabled={submitting} className="btn-primary">{submitting?'Creating...':'Create Offer'}</button></div>
        </div>
      )}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/10"><h3 className="font-bold text-on-surface text-sm flex items-center gap-2"><span className="material-symbols-outlined text-primary text-base" style={{fontVariationSettings:"'FILL' 1"}}>trending_up</span>Campaign Performance</h3></div>
        {loading ? <div className="p-12 text-center text-on-surface-variant text-sm">Loading...</div> : performance.length===0 ? <div className="p-12 text-center text-on-surface-variant text-sm">No offers yet</div> : (
          <table className="kp-table">
            <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Used</th><th>Revenue</th><th>Status</th></tr></thead>
            <tbody>{performance.map(o=>(<tr key={o.id}><td><span className="badge-cyan font-mono">{o.code}</span></td><td>{o.discountType}</td><td>{o.discountType==='PERCENTAGE'?`${o.discountValue}%`:`₹${o.discountValue}`}</td><td>{o.usageCount??0}</td><td className="text-primary font-bold">₹{(o.totalRevenue||0).toLocaleString('en-IN')}</td><td><span className={`badge ${o.isActive?'badge-green':'badge-red'}`}>{o.isActive?'Active':'Inactive'}</span></td></tr>))}</tbody>
          </table>
        )}
      </div>
    </div>
  )
}