import { useEffect, useState } from 'react'
import { reportApi } from '../../services/api'
import toast from 'react-hot-toast'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'

const TABS = [
  { key:'sales',     label:'Sales Report',       icon:'bar_chart_4_bars' },
  { key:'profit',    label:'Profit & Loss',       icon:'trending_up' },
  { key:'analytics', label:'Product Analytics',   icon:'inventory_2' },
  { key:'deadstock', label:'Dead Stock',           icon:'warning' },
]

const CT = ({ active, payload, label }) => {
  if (!active||!payload?.length) return null
  return (
    <div className="glass rounded-xl px-3 py-2 text-xs shadow-glass">
      <p className="text-on-surface-variant mb-1">{label}</p>
      {payload.map((p,i)=><p key={i} style={{color:p.color}} className="font-semibold">{typeof p.value==='number'?`₹${p.value.toLocaleString('en-IN')}`:p.value}</p>)}
    </div>
  )
}

export default function ReportsPage() {
  const [tab, setTab] = useState('sales')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  const fetchReport = async () => {
    setLoading(true); setData(null)
    try {
      const r = await { sales:reportApi.getSales, profit:reportApi.getProfit, analytics:reportApi.getAnalytics, deadstock:reportApi.getDeadStock }[tab]()
      setData(r.data)
    } catch { toast.error('Failed to load report') }
    finally { setLoading(false) }
  }
  useEffect(()=>{ fetchReport() },[tab])

  const summary = data?.summary || {}
  const items = Array.isArray(data) ? data : (data?.products||data?.items||[])
  const dailyData = data?.daily || []
  const monthlyData = data?.monthly || []

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div><h1 className="page-title">Reports</h1><p className="page-subtitle">Business analytics and insights</p></div>
        <button onClick={fetchReport} className="btn-ghost gap-2 text-xs"><span className="material-symbols-outlined text-sm">refresh</span>Refresh</button>
      </div>
      <div className="flex gap-1 p-1 rounded-2xl bg-surface-container-low border border-outline-variant/10 w-fit flex-wrap">
        {TABS.map(({key,label,icon})=>(
          <button
			key={key}
			onClick={() => setTab(key)}
			className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
				tab === key
				? 'nav-active'
				: 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
			}`}
			>
			<span className="material-symbols-outlined text-sm">{icon}</span>
			{label}
			</button>
        ))}
      </div>
      {loading && <div className="glass-card p-12 text-center"><div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" /><p className="text-on-surface-variant text-sm">Loading report...</p></div>}
      {!loading && data && (
        <div className="space-y-5 animate-fade-in">
          {(tab==='sales'||tab==='profit') && (
            <div className="grid grid-cols-4 gap-4 stagger">
              {tab==='sales' && [
                { label:'Total Sales', value:summary.totalSales||0, color:'text-on-surface' },
                { label:'Total Revenue', value:`₹${(summary.totalRevenue||0).toLocaleString('en-IN')}`, color:'text-primary' },
                { label:'Avg Sale', value:`₹${(summary.avgSaleValue||0).toLocaleString('en-IN')}`, color:'text-secondary' },
                { label:'Returns', value:summary.returns||0, color:'text-error' },
              ].map(({label,value,color})=>(<div key={label} className="stat-card"><p className={`text-2xl font-extrabold ${color}`}>{value}</p><p className="text-on-surface-variant text-xs mt-0.5">{label}</p></div>))}
              {tab==='profit' && [
                { label:'Revenue', value:`₹${(summary.revenue||0).toLocaleString('en-IN')}`, color:'text-primary' },
                { label:'COGS', value:`₹${(summary.cogs||0).toLocaleString('en-IN')}`, color:'text-error' },
                { label:'Gross Profit', value:`₹${(summary.grossProfit||0).toLocaleString('en-IN')}`, color:'text-secondary' },
                { label:'Net Margin', value:`${summary.margin||0}%`, color:'text-tertiary' },
              ].map(({label,value,color})=>(<div key={label} className="stat-card"><p className={`text-2xl font-extrabold ${color}`}>{value}</p><p className="text-on-surface-variant text-xs mt-0.5">{label}</p></div>))}
            </div>
          )}
          {tab==='sales' && dailyData.length>0 && (
            <div className="glass-card p-5">
              <h3 className="font-bold text-on-surface mb-4">Daily Revenue</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={dailyData}><CartesianGrid strokeDasharray="3 3" stroke="rgba(64,72,93,0.3)" vertical={false} />
                  <XAxis dataKey="date" tick={{fill:'#6d758c',fontSize:11}} axisLine={false} tickLine={false} />
                  <YAxis tick={{fill:'#6d758c',fontSize:11}} axisLine={false} tickLine={false} tickFormatter={v=>`₹${(v/1000).toFixed(0)}k`} />
                  <Tooltip content={<CT />} /><Bar dataKey="revenue" fill="#96f8ff" radius={[6,6,0,0]} /></BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {tab==='profit' && monthlyData.length>0 && (
            <div className="glass-card p-5">
              <h3 className="font-bold text-on-surface mb-4">Monthly Profit Trend</h3>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" stroke="rgba(64,72,93,0.3)" vertical={false} />
                  <XAxis dataKey="month" tick={{fill:'#6d758c',fontSize:11}} axisLine={false} tickLine={false} />
                  <YAxis tick={{fill:'#6d758c',fontSize:11}} axisLine={false} tickLine={false} />
                  <Tooltip content={<CT />} /><Line type="monotone" dataKey="profit" stroke="#d17dfa" strokeWidth={2.5} dot={{fill:'#d17dfa',r:3}} /></LineChart>
              </ResponsiveContainer>
            </div>
          )}
          {(tab==='analytics'||tab==='deadstock') && (
            <div className="glass-card overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/10">
                <h3 className="font-bold text-on-surface text-sm">{tab==='analytics'?'Top Products':'Dead Stock Items'}</h3>
              </div>
              {items.length===0 ? <div className="p-12 text-center text-on-surface-variant text-sm">{tab==='deadstock'?'✓ No dead stock found':'No data'}</div> : (
                <table className="kp-table">
                  <thead><tr>{tab==='analytics'?<><th>#</th><th>Product</th><th>Units Sold</th><th>Revenue</th></>:<><th>Product</th><th>Variant</th><th>Stock</th><th>Last Moved</th></>}</tr></thead>
                  <tbody>{items.slice(0,20).map((item,i)=>(
                    <tr key={i}>{tab==='analytics'?
                      <><td className="text-on-surface-variant">{i+1}</td><td><span className="cell-primary">{item.name||item.productName||'—'}</span></td><td>{item.unitsSold??item.quantity??'—'}</td><td className="text-primary font-bold">₹{(item.revenue||0).toLocaleString('en-IN')}</td></>:
                      <><td><span className="cell-primary">{item.productName||'—'}</span></td><td>{item.size}/{item.color}</td><td><span className="badge-yellow badge">{item.stock}</span></td><td>{item.lastMoved?new Date(item.lastMoved).toLocaleDateString('en-IN'):'Never'}</td></>
                    }</tr>
                  ))}</tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}