// ✅ OPTIMIZED: DashboardPage.jsx
// Key changes:
//   1. saleApi.getAll() → reads from shared 'sales' cache (same data as SalesPage, zero extra fetch)
//   2. dashboardApi.getBranch() → cached with 2-min TTL
//   3. stockApi.getPending() → cached with 30-sec TTL
//   4. Skeleton stat cards on first load — no blank flash
//   5. useMemo for chart + today's stats — no recalc on re-render

import { useMemo } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useNavigate } from 'react-router-dom'
import { dashboardApi, saleApi, stockApi } from '../../services/api'
import { useApiCache } from '../../hooks/useApiCache'
import { SkeletonStatCard } from '../../components/ui/Skeleton'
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
  if (loading) return <SkeletonStatCard />
  return (
    <div className="stat-card animate-slide-up">
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2 rounded-lg ${accent ? 'bg-primary/15' : 'bg-surface-container-high'}`}>
          <Icon size={16} className={accent ? 'text-primary' : 'text-on-surface-variant'} />
        </div>
      </div>
      <p className="font-display text-2xl text-on-surface font-semibold">{value ?? '—'}</p>
      <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
      {sub && <p className="text-outline text-[10px] mt-1">{sub}</p>}
    </div>
  )
}

export default function DashboardPage() {
  const { user, activeBranch, isOwner } = useAuth()
  const navigate = useNavigate()

  const h        = new Date().getHours()
  const greeting = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'

  // ✅ All three use shared cache — zero duplicate fetches across pages
  const { data: stats,   loading: statsLoading,   refresh: refreshStats }
    = useApiCache('dashboard', () => dashboardApi.getBranch(), { ttl: 2 * 60_000 })

  // ✅ Reads from the SAME 'sales' cache as SalesPage — no extra API call
  const { data: sales,   loading: salesLoading,   refresh: refreshSales }
    = useApiCache('sales', () => saleApi.getAll(), { ttl: 2 * 60_000 })

  const { data: pending, loading: pendingLoading, refresh: refreshPending }
    = useApiCache('stock-pending', () => stockApi.getPending(), {
        ttl:     30_000,   // 30s — pending stock changes more frequently
        enabled: isOwner,
      })

  const loading = statsLoading || salesLoading

  // ✅ memoized — only recalcs when sales changes
  const { todaySales, todayRevenue, totalRevenue, chartData } = useMemo(() => {
    const allSales = sales || []
    const today = new Date().toDateString()

    const todaySales  = allSales.filter(s => new Date(s.createdAt).toDateString() === today)
    const todayRevenue = todaySales.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0)
    const totalRevenue = allSales.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0)

    const chartData = []
    for (let i = 6; i >= 0; i--) {
      const d   = new Date()
      d.setDate(d.getDate() - i)
      const ds  = d.toDateString()
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' })
      const rev   = allSales
        .filter(s => new Date(s.createdAt).toDateString() === ds)
        .reduce((sum, s) => sum + (s.totalAmount ?? 0), 0)
      chartData.push({ day: label, sales: rev })
    }

    return { todaySales, todayRevenue, totalRevenue, chartData }
  }, [sales])

  const pendingCount = (pending || []).length || (stats?.pendingTransfers ?? 0)

  const refreshAll = () => {
    refreshStats(); refreshSales()
    if (isOwner) refreshPending()
  }

  const MODULES = [
    { to: '/sales',     label: 'Sales',      sub: `${(sales||[]).length} transactions`,  icon: ShoppingCart,   show: ['OWNER','CASHIER']    },
    { to: '/stock',     label: 'Stock',      sub: 'Manage inventory',                    icon: Package,        show: ['OWNER','INVENTORY']  },
    { to: '/transfers', label: 'Transfers',  sub: 'Between branches',                    icon: ArrowLeftRight, show: ['OWNER','INVENTORY']  },
    { to: '/reports',   label: 'Reports',    sub: 'P&L, analytics',                      icon: TrendingUp,     show: ['OWNER']              },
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
        <button onClick={refreshAll} disabled={loading} className="btn-ghost text-xs cursor-pointer">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Today's Revenue"  value={`₹${todayRevenue.toLocaleString('en-IN')}`} sub={`${todaySales.length} sale${todaySales.length !== 1 ? 's' : ''}`} icon={TrendingUp} accent loading={loading} />
        <StatCard label="Total Revenue"    value={`₹${totalRevenue.toLocaleString('en-IN')}`} sub="All time"                           icon={ShoppingCart} loading={loading} />
        <StatCard label="Pending Approvals" value={pendingCount}                               sub="Stock movements"                   icon={Package}      loading={loading || pendingLoading} />
        <StatCard label="Total Transactions" value={(sales||[]).length}                        sub="All branches"                      icon={ArrowLeftRight} loading={loading} />
      </div>

      {/* Chart */}
      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-on-surface font-semibold text-sm">Revenue — Last 7 Days</h2>
          <span className="text-outline text-xs">{activeBranch?.name}</span>
        </div>
        {loading ? (
          <div className="h-48 flex items-end gap-2 px-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex-1 rounded-t-sm bg-surface-container-high animate-pulse"
                   style={{ height: `${30 + Math.random() * 60}%`, animationDelay: `${i * 50}ms` }} />
            ))}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(64,72,93,0.15)" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--color-outline)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--color-outline)' }} axisLine={false} tickLine={false}
                     tickFormatter={v => v >= 1000 ? `${(v/1000).toFixed(0)}k` : v} />
              <Tooltip content={<CustomTooltip />} />
              <Line type="monotone" dataKey="sales" stroke="var(--color-primary)" strokeWidth={2}
                    dot={{ r: 3, fill: 'var(--color-primary)' }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Quick modules */}
      <div>
        <h2 className="text-on-surface font-semibold text-sm mb-3">Quick Access</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {MODULES.map(({ to, label, sub, icon: Icon }) => (
            <button key={to} onClick={() => navigate(to)}
              className="glass-card p-5 text-left hover:border-primary/30 transition-all cursor-pointer group animate-slide-up">
              <div className="p-2 rounded-lg bg-primary/10 w-fit mb-3 group-hover:bg-primary/20 transition-colors">
                <Icon size={16} className="text-primary" />
              </div>
              <p className="text-on-surface text-sm font-semibold">{label}</p>
              <p className="text-outline text-xs mt-0.5">{sub}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Pending stock (owner only) */}
      {isOwner && (pending||[]).length > 0 && (
        <div className="glass-card overflow-hidden border border-yellow-400/15">
          <div className="px-5 py-3 border-b border-outline-variant/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
              <h3 className="text-on-surface font-semibold text-sm">Pending Stock Approvals ({pending.length})</h3>
            </div>
            <button onClick={() => navigate('/stock')} className="text-primary text-xs hover:underline cursor-pointer">
              View all →
            </button>
          </div>
          <div className="divide-y divide-outline-variant/8">
            {pending.slice(0, 5).map(m => (
              <div key={m.id} className="px-5 py-3 flex items-center justify-between">
                <div>
                  <p className="text-on-surface text-xs font-medium">{m.variant?.product?.name || '—'}</p>
                  <p className="text-outline text-[10px]">{m.variant?.size}/{m.variant?.color} · {m.quantity} units</p>
                </div>
                <span className="badge badge-yellow text-[10px]">PENDING</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
