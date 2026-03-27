import { useEffect, useState } from 'react'
import { expenseApi } from '../../services/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(true)
  const [show, setShow] = useState(false)
  const [form, setForm] = useState({ description:'', amount:'', category:'', date: new Date().toISOString().split('T')[0] })
  const [submitting, setSubmitting] = useState(false)

  const load = () => { expenseApi.getAll().then(r=>setExpenses(r.data)).catch(()=>toast.error('Failed')).finally(()=>setLoading(false)) }
  useEffect(()=>{ load() },[])

  const handleSubmit = async () => {
    if (!form.description||!form.amount) { toast.error('Required fields missing'); return }
    setSubmitting(true)
    try { await expenseApi.create({...form,amount:Number(form.amount)}); toast.success('Recorded'); setShow(false); setForm({ description:'', amount:'', category:'', date: new Date().toISOString().split('T')[0] }); load() }
    catch(e) { toast.error(e.response?.data?.message||'Failed') }
    finally { setSubmitting(false) }
  }
  const total = expenses.reduce((s,e)=>s+(e.amount||0),0)

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div><h1 className="page-title">Expenses</h1><p className="page-subtitle">Track business expenses by branch</p></div>
        <button onClick={()=>setShow(!show)} className="btn-primary"><span className="material-symbols-outlined text-base">add</span>{show?'Cancel':'Add Expense'}</button>
      </div>
      <div className="grid grid-cols-3 gap-4 stagger">
        {[{ label:'Total Expenses', value:`₹${total.toLocaleString('en-IN')}`, color:'text-error' },
          { label:'Records', value:expenses.length, color:'text-on-surface' },
          { label:'Average', value:`₹${expenses.length?Math.round(total/expenses.length).toLocaleString('en-IN'):0}`, color:'text-secondary' }].map(({label,value,color})=>(
          <div key={label} className="stat-card"><p className={`text-2xl font-extrabold ${color}`}>{value}</p><p className="text-on-surface-variant text-xs mt-0.5">{label}</p></div>
        ))}
      </div>
      {show && (
        <div className="glass-card p-6 max-w-xl animate-slide-up">
          <h3 className="font-bold text-on-surface mb-5">New Expense</h3>
          <div className="space-y-4">
            <div><label className="label">Description</label><input className="input-field" placeholder="What was this expense for?" value={form.description} onChange={e=>setForm(p=>({...p,description:e.target.value}))} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Amount (₹)</label><input type="number" className="input-field" min={0} value={form.amount} onChange={e=>setForm(p=>({...p,amount:e.target.value}))} /></div>
              <div><label className="label">Category</label>
                <select className="select-field" value={form.category} onChange={e=>setForm(p=>({...p,category:e.target.value}))}>
                  <option value="">Select</option>
                  {['Rent','Utilities','Salaries','Transport','Marketing','Maintenance','Other'].map(c=><option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div><label className="label">Date</label><input type="date" className="input-field" value={form.date} onChange={e=>setForm(p=>({...p,date:e.target.value}))} /></div>
            <button onClick={handleSubmit} disabled={submitting} className="btn-primary w-full justify-center">{submitting?'Saving...':'Record Expense'}</button>
          </div>
        </div>
      )}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/10"><h3 className="font-bold text-on-surface text-sm">Expense History</h3></div>
        {loading ? <div className="p-12 text-center text-on-surface-variant text-sm">Loading...</div> : expenses.length===0 ? <div className="p-12 text-center text-on-surface-variant text-sm">No expenses yet</div> : (
          <table className="kp-table">
            <thead><tr><th>Description</th><th>Category</th><th>Amount</th><th>Date</th></tr></thead>
            <tbody>{expenses.map(e=>(<tr key={e.id}><td><span className="cell-primary">{e.description}</span></td><td>{e.category?<span className="badge-blue badge">{e.category}</span>:'—'}</td><td><span className="text-error font-bold">₹{(e.amount||0).toLocaleString('en-IN')}</span></td><td>{e.date?format(new Date(e.date),'dd MMM yyyy'):'—'}</td></tr>))}</tbody>
          </table>
        )}
      </div>
    </div>
  )
}