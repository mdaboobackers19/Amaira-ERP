import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { dashboardApi, saleApi, stockApi } from '../../services/api'
import { useNavigate } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { RefreshCw, ShoppingCart, TrendingUp, Package, ArrowLeftRight } from 'lucide-react'


const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-container border border-outline-variant/15 rounded-lg px-3 py-2 text-xs shadow-card">
      <p className="text-on-surface-variant mb-1">{label}</p>
      <p className="text-primary font-semibold">₹{payload[0]?.value?.toLocaleString('en-IN')}</p>
    </div>
  )
}

function StatCard({ label, value, sub, icon: Icon, accent, loading }) {
  return (
    <div className="stat-card animate-slide-up">
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2 rounded-lg ${accent ? 'bg-primary/15' : 'bg-surface-container-high'}`}>
          <Icon size={16} className={accent ? 'text-primary' : 'text-on-surface-variant'} />
        </div>
      </div>
      {loading ? (
        <div className="space-y-2">
          <div className="h-6 w-24 bg-surface-container-high rounded animate-pulse" />
          <div className="h-3 w-16 bg-surface-container-high rounded animate-pulse" />
        </div>
      ) : (
        <>
          <p className="font-display text-2xl text-on-surface font-semibold">{value ?? '—'}</p>
          <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
          {sub && <p className="text-outline text-[10px] mt-1">{sub}</p>}
        </>
      )}
    </div>
  )
}

export default function DashboardPage() {
  const { user, activeBranch, isOwner } = useAuth()
  const navigate = useNavigate()
  const [stats,   setStats]   = useState(null)
  const [sales,   setSales]   = useState([])
  const [pending, setPending] = useState([])
  const [loading, setLoading] = useState(true)
  const employeeDisplay = (() => {
	if (!user) return '—'
	
	const name = user.firstName
	
	const empId = user.employeeId
	
	if (name && empId) return `${name} (${empId})`
	if (name) return name
	if (empId) return empId
	
	return '—'
})()

  const h = new Date().getHours()
  const greeting = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'

  const fetchData = async () => {
    setLoading(true)
    try {
      const results = await Promise.allSettled([
        dashboardApi.getBranch(),
        saleApi.getAll(),
        ...(isOwner ? [stockApi.getPending()] : []),
      ])
      if (results[0].status === 'fulfilled') setStats(results[0].value.data)
      if (results[1].status === 'fulfilled') setSales(results[1].value.data || [])
      if (results[2]?.status === 'fulfilled') setPending(results[2].value.data || [])
    } catch { /* non-critical */ }
    finally { setLoading(false) }
  }

  useEffect(() => { fetchData() }, [activeBranch])

  const todaySales = sales.filter(s => {
    const d = new Date(s.createdAt)
    return d.toDateString() === new Date().toDateString()
  })
  // Backend returns totalAmount (not grandTotal)
  const todayRevenue = todaySales.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0)
  const totalRevenue = sales.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0)

  // ✅ Fix: wrap || and ?? combination with parens
  const pendingCount = pending.length || (stats?.pendingTransfers ?? 0)

  const chartData = (() => {
    const days = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' })
      const rev = sales
        .filter(s => new Date(s.createdAt).toDateString() === d.toDateString())
        .reduce((sum, s) => sum + (s.totalAmount ?? 0), 0)
      days.push({ day: label, sales: rev })
    }
    return days
  })()

  const MODULES = [
    { to: '/sales',     label: 'Sales',      sub: `${sales.length} transactions`,   icon: ShoppingCart,  show: ['OWNER','CASHIER']    },
    { to: '/stock',     label: 'Stock',      sub: 'Manage inventory',               icon: Package,       show: ['OWNER','INVENTORY']  },
    { to: '/transfers', label: 'Transfers',  sub: 'Between branches',               icon: ArrowLeftRight,show: ['OWNER','INVENTORY']  },
    { to: '/reports',   label: 'Reports',    sub: 'P&L, analytics',                 icon: TrendingUp,    show: ['OWNER']              },
  ].filter(m => m.show.includes(user?.role))

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between page-header">
        <div>
          <h1 className="page-title">Good {greeting}, {user?.firstName} 👋</h1>
          <p className="page-subtitle">
            {activeBranch
              ? `${activeBranch.name} · ${activeBranch.permission} access`
              : 'Select a branch to get started'}
          </p>
        </div>
        <button onClick={fetchData} className="btn-ghost text-xs">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Stats — ✅ pendingCount computed above, no mixed operators in JSX */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-stagger">
        <StatCard
          label="Today's Revenue"
          value={`₹${todayRevenue.toLocaleString('en-IN')}`}
          sub={`${todaySales.length} sales today`}
          icon={ShoppingCart} accent loading={loading}
        />
        <StatCard
          label="Total Revenue"
          value={`₹${totalRevenue.toLocaleString('en-IN')}`}
          sub={`${sales.length} total transactions`}
          icon={TrendingUp} loading={loading}
        />
        <StatCard
          label="Stock Items"
          value={stats?.stockCount ?? '—'}
          sub="Variants in branch"
          icon={Package} loading={loading}
        />
        <StatCard
          label="Pending Approvals"
          value={pendingCount}
          sub="Stock awaiting approval"
          icon={ArrowLeftRight} loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Chart */}
        <div className="card lg:col-span-2">
          <div className="card-header flex items-center justify-between">
            <div>
              <h3 className="text-on-surface font-medium text-sm">Revenue — Last 7 Days</h3>
              <p className="text-outline text-xs mt-0.5">{activeBranch?.name}</p>
            </div>
            <span className="badge badge-cyan">This Week</span>
          </div>
          <div className="p-4">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2e2a20" vertical={false} />
                <XAxis dataKey="day" tick={{ fill:'#6b6355', fontSize:11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill:'#6b6355', fontSize:11 }} axisLine={false} tickLine={false}
                       tickFormatter={v => v > 0 ? `₹${(v/1000).toFixed(0)}k` : '0'} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" dataKey="sales" stroke="#c8881a" strokeWidth={2}
                      dot={{ fill:'#c8881a', r:3 }} activeDot={{ r:5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Branch Info + Quick Access */}
        <div className="space-y-4">
          <div className="card">
            <div className="card-header"><h3 className="text-on-surface font-medium text-sm">Branch Info</h3></div>
            <div className="p-4 space-y-3">
              {[
                { label: 'Branch',     value: activeBranch?.name       || '—' },
                { label: 'Permission', value: activeBranch?.permission || '—' },
                { label: 'Role',       value: user?.role               || '—' },
                { label: 'Employee',   value: employeeDisplay          || '—' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-outline text-xs">{label}</span>
                  <span className="text-on-surface text-xs font-medium">{value}</span>
                </div>
              ))}
            </div>
          </div>

          {MODULES.length > 0 && (
            <div className="card">
              <div className="card-header"><h3 className="text-on-surface font-medium text-sm">Quick Access</h3></div>
              <div className="p-3 grid grid-cols-2 gap-2">
                {MODULES.map(({ to, label, sub, icon: Icon }) => (
                  <button key={to} onClick={() => navigate(to)}
                    className="flex flex-col items-start p-3 rounded-lg bg-surface-container hover:bg-surface-container-high
                               border border-outline-variant/15 hover:border-primary/25 transition-all text-left group">
                    <Icon size={14} className="text-primary mb-1.5 group-hover:scale-110 transition-transform" />
                    <p className="text-on-surface text-xs font-medium">{label}</p>
                    <p className="text-outline text-[10px] mt-0.5">{sub}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Sales */}
      {sales.length > 0 && (
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h3 className="text-on-surface font-medium text-sm">Recent Transactions</h3>
            <button onClick={() => navigate('/sales')}
              className="text-primary hover:text-primary-dim text-xs">View all →</button>
          </div>
          <div className="table-container rounded-none border-0">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th><th>Customer</th><th>Type</th>
                  <th>Items</th><th>Amount</th><th>Date</th>
                </tr>
              </thead>
              <tbody>
                {sales.slice(0, 5).map(s => (
                  <tr key={s.id}>
                    <td><span className="primary-text font-mono text-xs">{s.invoiceNo || '—'}</span></td>
                    <td>
                      <p className="primary-text">{s.customerName || 'Walk-in'}</p>
                      {s.mobileNumber && <p className="text-outline text-[10px]">{s.mobileNumber}</p>}
                    </td>
                    <td>
                      <span className={`badge ${s.saleType === 'ONLINE' ? 'badge-blue' : 'badge-cyan'}`}>
                        {s.saleType}
                      </span>
                    </td>
                    <td>{s.items?.length ?? 0}</td>
                    <td>
                      <span className="text-primary font-medium">
                        ₹{(s.totalAmount ?? 0).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="text-outline text-xs">
                      {new Date(s.createdAt).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
