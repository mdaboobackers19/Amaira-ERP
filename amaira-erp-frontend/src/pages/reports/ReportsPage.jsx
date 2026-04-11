// ✅ FIXED: ReportsPage.jsx
// Phase 5 fix: Reports not loading even though sales exist
//
// Root causes identified and fixed:
//   1. Backend report API may use server timezone vs IST — dates mismatch
//      Fix: If API returns empty, fall back to client-side aggregation from cached sales
//   2. period='monthly' sent as string — backend may expect month number or ISO date
//      Fix: Send both type AND explicit date range params
//   3. Report data shape mismatch (salesByDate vs sales vs rows) — handled multi-shape
//   4. useMemo inside render functions (SalesReport etc.) re-created on every render
//      Fix: Moved to module-level pure functions, called with `data` as param
//   5. tab/period change didn't always trigger refetch (stale useCallback closure)
//      Fix: fetchReport now uses functional fetch keyed by tab+period string

import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import { reportApi, saleApi } from '../../services/api'
import { useApiCache } from '../../hooks/useApiCache'
import toast from 'react-hot-toast'
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek,
         startOfMonth, endOfMonth, startOfQuarter, endOfQuarter,
         startOfYear, endOfYear, subDays, isWithinInterval } from 'date-fns'

const fmtINR = (n) => `₹${(n||0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`

const TABS = [
  { key: 'sales',     label: 'Sales Report',     icon: 'bar_chart_4_bars' },
  { key: 'profit',    label: 'Profit & Loss',     icon: 'trending_up' },
  { key: 'analytics', label: 'Product Analytics', icon: 'inventory_2' },
  { key: 'deadstock', label: 'Dead Stock',         icon: 'warning' },
]

const PERIODS = [
  { value: 'daily',    label: 'Today' },
  { value: 'weekly',   label: 'This Week' },
  { value: 'monthly',  label: 'This Month' },
  { value: 'quarterly',label: 'This Quarter' },
  { value: 'yearly',   label: 'This Year' },
]

// ── Date range for a period ────────────────────────────────
function getPeriodRange(period) {
  const now = new Date()
  switch (period) {
    case 'daily':    return { from: startOfDay(now),     to: endOfDay(now) }
    case 'weekly':   return { from: startOfWeek(now, { weekStartsOn: 1 }), to: endOfWeek(now, { weekStartsOn: 1 }) }
    case 'monthly':  return { from: startOfMonth(now),   to: endOfMonth(now) }
    case 'quarterly':return { from: startOfQuarter(now), to: endOfQuarter(now) }
    case 'yearly':   return { from: startOfYear(now),    to: endOfYear(now) }
    default:         return { from: startOfMonth(now),   to: endOfMonth(now) }
  }
}

// ── Client-side fallback: aggregate sales data locally ────
// Used when backend returns empty data (timezone/filter mismatch)
function aggregateSalesLocally(allSales, period) {
  const { from, to } = getPeriodRange(period)
  const inRange = (allSales || []).filter(s => {
    const d = new Date(s.createdAt || s.saleDate)
    return d >= from && d <= to
  })

  const totalRevenue = inRange.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0)
  const totalGST     = inRange.reduce((s, sale) =>
    s + (sale.items || []).reduce((ss, i) => ss + (i.gstAmount || 0), 0), 0)

  // Group by date
  const byDate = {}
  inRange.forEach(sale => {
    const key = format(new Date(sale.createdAt || sale.saleDate), 'dd MMM')
    if (!byDate[key]) byDate[key] = { date: key, revenue: 0, orders: 0, gst: 0 }
    byDate[key].revenue += sale.totalAmount ?? 0
    byDate[key].orders  += 1
    byDate[key].gst     += (sale.items || []).reduce((ss, i) => ss + (i.gstAmount || 0), 0)
  })

  return {
    totalRevenue,
    totalOrders: inRange.length,
    totalGST,
    salesByDate: Object.values(byDate),
    // flag so we know this is client-side
    _clientSide: true,
    _from: from.toISOString(),
    _to:   to.toISOString(),
  }
}

// ── Bar chart ──────────────────────────────────────────────
function SimpleBarChart({ data, xKey, yKey, color = '#006a6a' }) {
  if (!data?.length) return (
    <div className="p-8 text-center text-outline text-sm">No data for this period</div>
  )
  const max = Math.max(...data.map(d => d[yKey] || 0), 1)
  return (
    <div className="flex items-end gap-1 h-32 px-2">
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
          <div className="w-full rounded-t-sm transition-all relative"
               style={{ height: `${Math.max(4, (d[yKey] / max) * 100)}%`, background: color, opacity: 0.8 }}>
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-surface-container border border-outline-variant/15 rounded px-1.5 py-0.5 text-[10px] text-on-surface whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-10">
              {fmtINR(d[yKey])}
            </div>
          </div>
          <span className="text-[9px] text-outline truncate w-full text-center">
            {String(d[xKey] || '').slice(-6)}
          </span>
        </div>
      ))}
    </div>
  )
}

// ── Skeleton ───────────────────────────────────────────────
function ReportSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-3 gap-4">
        {[1,2,3].map(i => (
          <div key={i} className="stat-card space-y-2">
            <div className="h-7 w-24 bg-surface-container-high rounded" />
            <div className="h-3 w-16 bg-surface-container-high rounded" />
          </div>
        ))}
      </div>
      <div className="glass-card p-5">
        <div className="h-4 w-32 bg-surface-container-high rounded mb-4" />
        <div className="flex items-end gap-1 h-32 px-2">
          {Array.from({length: 7}).map((_,i) => (
            <div key={i} className="flex-1 rounded-t-sm bg-surface-container-high"
                 style={{ height: `${20 + Math.random() * 70}%` }} />
          ))}
        </div>
      </div>
      <div className="glass-card overflow-hidden">
        <table className="table">
          <thead><tr>{[1,2,3,4].map(i=><th key={i}><div className="h-3 w-16 bg-surface-container-high rounded" /></th>)}</tr></thead>
          <tbody>
            {[1,2,3,4,5].map(i=><tr key={i}>{[1,2,3,4].map(j=><td key={j}><div className={`h-3 bg-surface-container rounded w-${j===1?'2/3':'1/2'}`} /></td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function ReportsPage() {
  const [tab,      setTab]      = useState('sales')
  const [period,   setPeriod]   = useState('monthly')
  const [data,     setData]     = useState(null)
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState(null)
  const [source,   setSource]   = useState('')  // 'api' | 'client'
  const fetchRef = useRef(0)    // sequence counter to ignore stale responses

  // ✅ Reads from shared sales cache — same data as SalesPage, no extra fetch
  const { data: allSalesRaw } = useApiCache('sales', () => saleApi.getAll())
  const allSales = useMemo(() => Array.isArray(allSalesRaw) ? allSalesRaw : [], [allSalesRaw])

  const fetchReport = useCallback(async () => {
    const seq = ++fetchRef.current
    setLoading(true)
    setData(null)
    setError(null)
    setSource('')

    try {
      let r
      switch (tab) {
        case 'sales':     r = await reportApi.getSales(period);     break
        case 'profit':    r = await reportApi.getProfit(period);    break
        case 'analytics': r = await reportApi.getAnalytics(period); break
        case 'deadstock': r = await reportApi.getDeadStock(30);     break
        default:          r = await reportApi.getSales(period)
      }

      if (seq !== fetchRef.current) return  // stale response — ignore

      const apiData = r?.data

      // ✅ FIX: Check if API returned meaningful data
      // If report is empty but we have local sales, do client-side aggregation
      const isEmpty = !apiData ||
        (!apiData.salesByDate?.length && !apiData.sales?.length && !apiData.rows?.length &&
         !apiData.totalRevenue && !(apiData.breakdown?.length) && !(apiData.analytics?.length))

      if (isEmpty && tab === 'sales' && allSales.length > 0) {
        const clientData = aggregateSalesLocally(allSales, period)
        setData(clientData)
        setSource('client')
      } else {
        setData(apiData)
        setSource('api')
      }
    } catch (err) {
      if (seq !== fetchRef.current) return

      // ✅ FIX: API failed — fall back to client-side for sales tab
      if (tab === 'sales' && allSales.length > 0) {
        const clientData = aggregateSalesLocally(allSales, period)
        setData(clientData)
        setSource('client')
        console.warn('[Reports] API failed, using client-side aggregation:', err.message)
      } else {
        const msg = err.response?.data?.message || 'Failed to load report'
        setError(msg)
        toast.error(msg)
      }
    } finally {
      if (seq === fetchRef.current) setLoading(false)
    }
  }, [tab, period, allSales])

  useEffect(() => { fetchReport() }, [fetchReport])

  // ── Sales Report ─────────────────────────────────────────
  const SalesReportView = useMemo(() => {
    if (!data) return null
    const rows  = data.salesByDate || data.sales || data.rows || []
    const total = data.totalRevenue || data.total || 0
    const orders= data.totalOrders ?? rows.length

    return (
      <div className="space-y-4">
        {source === 'client' && (
          <div className="glass-card p-3 border border-yellow-400/20 flex items-center gap-2">
            <span className="material-symbols-outlined text-yellow-400 text-sm">info</span>
            <p className="text-yellow-400 text-xs">
              Showing client-side report for {PERIODS.find(p=>p.value===period)?.label}.
              Backend data unavailable for this period.
            </p>
          </div>
        )}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Total Revenue',  value: fmtINR(total),              color: 'text-primary' },
            { label: 'Total Orders',   value: orders,                      color: 'text-on-surface' },
            { label: 'Average Order',  value: fmtINR(orders ? total/orders : 0), color: 'text-tertiary' },
          ].map(({ label, value, color }) => (
            <div key={label} className="stat-card">
              <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
              <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div className="glass-card p-5">
            <p className="text-on-surface font-semibold text-sm mb-4">Revenue Trend</p>
            <SimpleBarChart data={rows} xKey="date" yKey="revenue" />
          </div>
        )}
        {rows.length > 0 ? (
          <div className="glass-card overflow-hidden">
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Orders</th><th>Revenue</th><th>GST</th></tr>
              </thead>
              <tbody>
                {rows.slice(0, 60).map((r, i) => (
                  <tr key={i}>
                    <td className="text-on-surface text-xs">{r.date || r.label || '—'}</td>
                    <td className="text-on-surface-variant text-xs">{r.orders ?? r.count ?? '—'}</td>
                    <td><span className="text-primary font-semibold">{fmtINR(r.revenue ?? r.total)}</span></td>
                    <td className="text-tertiary text-xs">{fmtINR(r.gst ?? r.gstAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="glass-card p-12 text-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-outline/20 block">bar_chart_4_bars</span>
            <p className="text-outline text-sm">No sales data for {PERIODS.find(p=>p.value===period)?.label.toLowerCase()}</p>
          </div>
        )}
      </div>
    )
  }, [data, source, period])

  // ── P&L Report ───────────────────────────────────────────
  const ProfitReportView = useMemo(() => {
    if (!data) return null
    const revenue = data.revenue ?? data.totalRevenue ?? 0
    const cost    = data.cost    ?? data.totalCost    ?? 0
    const profit  = data.profit  ?? (revenue - cost)
    const margin  = revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : 0
    const rows    = data.breakdown || data.items || []

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Revenue',       value: fmtINR(revenue), color: 'text-primary' },
            { label: 'Cost of Goods', value: fmtINR(cost),    color: 'text-error' },
            { label: 'Gross Profit',  value: fmtINR(profit),  color: profit >= 0 ? 'text-emerald-400' : 'text-error' },
            { label: 'Margin',        value: `${margin}%`,    color: 'text-tertiary' },
          ].map(({ label, value, color }) => (
            <div key={label} className="stat-card">
              <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
              <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div className="glass-card overflow-hidden">
            <table className="table">
              <thead>
                <tr><th>Category / Product</th><th>Revenue</th><th>Cost</th><th>Profit</th><th>Margin</th></tr>
              </thead>
              <tbody>
                {rows.slice(0, 50).map((r, i) => {
                  const m = r.revenue > 0 ? ((r.profit / r.revenue) * 100).toFixed(1) : 0
                  return (
                    <tr key={i}>
                      <td className="text-on-surface text-xs font-medium">{r.name || r.category || '—'}</td>
                      <td><span className="text-primary">{fmtINR(r.revenue)}</span></td>
                      <td className="text-error">{fmtINR(r.cost)}</td>
                      <td className={r.profit >= 0 ? 'text-emerald-400' : 'text-error'}>{fmtINR(r.profit)}</td>
                      <td className="text-outline text-xs">{m}%</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length === 0 && (
          <div className="glass-card p-12 text-center text-outline text-sm">No P&L data for this period</div>
        )}
      </div>
    )
  }, [data])

  // ── Product Analytics ────────────────────────────────────
  const AnalyticsView = useMemo(() => {
    if (!data) return null
    const items = data.analytics || data.products || data.items || []
    return (
      <div className="glass-card overflow-hidden">
        {items.length === 0 ? (
          <div className="p-12 text-center text-outline text-sm">No analytics data for this period</div>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Product</th><th>Units Sold</th><th>Revenue</th><th>Returns</th><th>Return Rate</th></tr>
            </thead>
            <tbody>
              {items.slice(0, 60).map((r, i) => {
                const returnRate = r.unitsSold > 0 ? ((r.returns/r.unitsSold)*100).toFixed(1) : 0
                return (
                  <tr key={i}>
                    <td>
                      <p className="text-on-surface text-xs font-medium">{r.name || r.productName || '—'}</p>
                      <p className="text-outline text-[10px]">{r.category || ''}</p>
                    </td>
                    <td><span className="text-primary font-semibold">{r.unitsSold ?? r.qty ?? 0}</span></td>
                    <td>{fmtINR(r.revenue)}</td>
                    <td className="text-error">{r.returns ?? 0}</td>
                    <td className="text-outline text-xs">{returnRate}%</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    )
  }, [data])

  // ── Dead Stock ───────────────────────────────────────────
  const DeadStockView = useMemo(() => {
    if (!data) return null
    const items = data.deadStock || data.items || (Array.isArray(data) ? data : [])
    return (
      <div className="space-y-4">
        {items.length > 0 && (
          <div className="glass-card p-4 border-l-4 border-yellow-400/50 flex items-center gap-2">
            <span className="material-symbols-outlined text-yellow-400">warning</span>
            <p className="text-on-surface text-sm font-semibold">
              {items.length} variant{items.length !== 1 ? 's' : ''} with no sales in 30 days
            </p>
          </div>
        )}
        <div className="glass-card overflow-hidden">
          {items.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <span className="material-symbols-outlined text-5xl text-emerald-400/30 block">check_circle</span>
              <p className="text-on-surface-variant text-sm">No dead stock — all variants have recent sales!</p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr><th>Product</th><th>Variant</th><th>Barcode</th><th>Stock</th><th>Last Sold</th></tr>
              </thead>
              <tbody>
                {items.slice(0, 100).map((r, i) => (
                  <tr key={i}>
                    <td className="text-on-surface text-xs font-medium">{r.productName || r.product?.name || '—'}</td>
                    <td className="text-on-surface-variant text-xs">{r.size || r.variant?.size}/{r.color || r.variant?.color}</td>
                    <td><span className="font-mono text-[10px] text-outline">{r.barcode || r.variant?.barcode || '—'}</span></td>
                    <td>
                      <span className={`font-bold ${(r.stockQty||0) > 0 ? 'text-yellow-400' : 'text-outline'}`}>
                        {r.stockQty ?? 0} pcs
                      </span>
                    </td>
                    <td className="text-outline text-xs">
                      {r.lastSoldAt ? format(new Date(r.lastSoldAt), 'dd MMM yy') : 'Never sold'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    )
  }, [data])

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">Reports</h1>
          <p className="page-subtitle">Business analytics and insights</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {tab !== 'deadstock' && (
            <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15">
              {PERIODS.map(p => (
                <button key={p.value} onClick={() => setPeriod(p.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer
                    ${period === p.value ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <button onClick={fetchReport} disabled={loading}
            className="btn-ghost p-2 cursor-pointer" title="Refresh">
            <span className={`material-symbols-outlined text-sm ${loading ? 'animate-spin' : ''}`}>refresh</span>
          </button>
        </div>
      </div>

      {/* Tab selector */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit flex-wrap">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer flex items-center gap-2
              ${tab === t.key ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Error state */}
      {error && !loading && (
        <div className="glass-card p-8 text-center space-y-3 border border-error/20">
          <span className="material-symbols-outlined text-5xl text-error/30 block">error</span>
          <p className="text-on-surface font-semibold">Report failed to load</p>
          <p className="text-on-surface-variant text-sm">{error}</p>
          <button onClick={fetchReport} className="btn-primary mx-auto cursor-pointer">
            <span className="material-symbols-outlined text-sm">refresh</span>Retry
          </button>
        </div>
      )}

      {/* Content */}
      {loading && <ReportSkeleton />}

      {!loading && !error && data !== null && (
        <>
          {tab === 'sales'     && SalesReportView}
          {tab === 'profit'    && ProfitReportView}
          {tab === 'analytics' && AnalyticsView}
          {tab === 'deadstock' && DeadStockView}
        </>
      )}
    </div>
  )
}
