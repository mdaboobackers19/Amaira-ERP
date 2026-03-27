import { useEffect, useState } from 'react'
import { gstApi, reportApi } from '../../services/api'
import toast from 'react-hot-toast'

export default function GSTPage() {
  const [gstData, setGstData] = useState(null)
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(()=>{
    Promise.allSettled([gstApi.getReport(), reportApi.getGSTSummary()])
      .then(([g,s])=>{ if(g.status==='fulfilled') setGstData(g.value.data); if(s.status==='fulfilled') setSummary(s.value.data) })
      .finally(()=>setLoading(false))
  },[])

  const s = summary || {}
  const transactions = gstData ? (Array.isArray(gstData)?gstData:gstData.transactions||[]) : []

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div><h1 className="page-title">GST Reports</h1><p className="page-subtitle">CGST, SGST, IGST summary and filing status</p></div>
        <button className="btn-secondary gap-2"><span className="material-symbols-outlined text-base">download</span>Export</button>
      </div>
      {loading ? <div className="glass-card p-12 text-center"><div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" /><p className="text-on-surface-variant text-sm">Loading GST data...</p></div> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 stagger">
            {[
              { label:'Total CGST',  value:(s.totalCGST||0), color:'text-primary' },
              { label:'Total SGST',  value:(s.totalSGST||0), color:'text-secondary' },
              { label:'Total IGST',  value:(s.totalIGST||0), color:'text-tertiary' },
              { label:'Total GST',   value:(s.totalCGST||0)+(s.totalSGST||0)+(s.totalIGST||0), color:'text-green-400' },
            ].map(({ label, value, color }) => (
              <div key={label} className="stat-card">
                <p className={`text-2xl font-extrabold ${color}`}>₹{value.toLocaleString('en-IN',{minimumFractionDigits:2})}</p>
                <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
              </div>
            ))}
          </div>
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10"><h3 className="font-bold text-on-surface text-sm">GST Transaction Details</h3></div>
            {transactions.length===0 ? <div className="p-12 text-center text-on-surface-variant text-sm">No GST transactions</div> : (
              <table className="kp-table">
                <thead><tr><th>Invoice</th><th>Customer</th><th>GST No</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th></tr></thead>
                <tbody>{transactions.map((r,i)=>(<tr key={i}><td><span className="font-mono text-xs cell-primary">{r.invoiceNo||'—'}</span></td><td>{r.customerName||'Walk-in'}</td><td><span className="font-mono text-[10px] text-on-surface-variant">{r.gstNumber||'—'}</span></td><td>₹{(r.taxableAmount||0).toLocaleString('en-IN')}</td><td className="text-primary">₹{(r.cgst||0).toLocaleString('en-IN')}</td><td className="text-secondary">₹{(r.sgst||0).toLocaleString('en-IN')}</td><td className="text-tertiary">₹{(r.igst||0).toLocaleString('en-IN')}</td></tr>))}</tbody>
              </table>
            )}
          </div>
          <div className="glass-card p-5">
            <h3 className="font-bold text-on-surface text-sm mb-4">Filing Status</h3>
            <div className={`flex items-center gap-3 p-4 rounded-xl border \${s.eligibleForFiling?'border-green-400/20 bg-green-400/5':'border-yellow-400/20 bg-yellow-400/5'}`}>
              <div className={`w-2.5 h-2.5 rounded-full animate-pulse-soft \${s.eligibleForFiling?'bg-green-400':'bg-yellow-400'}`} />
              <div>
                <p className="text-on-surface text-sm font-semibold">{s.eligibleForFiling?'Eligible for GST Filing':'Not yet eligible'}</p>
                <p className="text-on-surface-variant text-xs mt-0.5">{s.message||'Check eligibility report for details'}</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}