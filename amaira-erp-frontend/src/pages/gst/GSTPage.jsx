// ✅ OPTIMIZED: GSTPage.jsx
// Changes:
//   1. useApiCache for GST report + rules — instant back-nav
//   2. Cache invalidated after add/delete rule
//   3. Null-safe rendering throughout
//   4. Net GST shown (sales GST minus return GST)
//   5. URL tab param preserved

import { useState, useMemo, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { gstApi, saleApi } from '../../services/api'
import { useApiCache, invalidateCache, setCacheData } from '../../hooks/useApiCache'
import { SkeletonTable, ErrorState } from '../../components/ui/Skeleton'
import { round2, fmtINR } from '../../utils/gst'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
]

export default function GSTPage() {
  const now  = new Date()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'rules' ? 'rules' : 'report'

  const [month,        setMonth]        = useState(now.getMonth() + 1)
  const [year,         setYear]         = useState(now.getFullYear())
  const [tab,          setTab]          = useState(initialTab)
  const [showHelp,     setShowHelp]     = useState(false)
  const [showAddRule,  setShowAddRule]  = useState(false)
  const [savingRule,   setSavingRule]   = useState(false)
  const [simPrice,     setSimPrice]     = useState('')
  const [simResult,    setSimResult]    = useState(null)
  const [simLoading,   setSimLoading]   = useState(false)
  const [exporting,    setExporting]    = useState(false)
  const [ruleForm,     setRuleForm]     = useState({
    name: '', minPrice: '', maxPrice: '', gstPercent: '', priority: '10', effectiveFrom: '',
  })

  // ✅ Cache key includes month+year so switching months uses right cache slot
  const reportKey = `gst-report-${year}-${month}`
  const { data: gstDataRaw, loading: reportLoading, error: reportError, refresh: refreshReport } =
    useApiCache(reportKey, () => gstApi.getReport(month, year).then(r => r.data || {}), {
      ttl: 5 * 60_000,   // 5 min — GST data doesn't change mid-month often
    })

  const { data: rulesRaw, loading: rulesLoading, error: rulesError, refresh: refreshRules } =
    useApiCache('gst-rules', () => gstApi.getRules().then(r => r.data || []), { ttl: 5 * 60_000 })

  // ✅ Reads from shared sales cache — zero extra fetch for return GST calc
  const { data: allSalesRaw } = useApiCache('sales', () => saleApi.getAll())

  // Always safe arrays/objects
  const gd      = gstDataRaw  || {}
  const rules   = Array.isArray(rulesRaw)   ? rulesRaw   : []
  const allSales = Array.isArray(allSalesRaw) ? allSalesRaw : []

  // ✅ FIX: Net GST = Sales GST − Return GST (client-side supplement)
  const { returnGST, returnTaxable } = useMemo(() => {
    let rGST = 0, rTaxable = 0
    allSales.forEach(sale => {
      const rets = sale.returns || []
      rets.forEach(ret => {
        const items = ret.items || []
        items.forEach(ri => {
          const si  = ri.saleItem || {}
          const qty = ri.quantity || 0
          if (qty > 0 && si.quantity > 0) {
            rGST     = round2(rGST     + (si.gstAmount   / si.quantity) * qty)
            rTaxable = round2(rTaxable + ((si.finalAmount - si.gstAmount) / si.quantity) * qty)
          }
        })
      })
    })
    return { returnGST: round2(rGST), returnTaxable: round2(rTaxable) }
  }, [allSales])

  const netGST     = round2((gd.totalGST     || gd.cgst + gd.sgst || 0) - returnGST)
  const netTaxable = round2((gd.taxableValue  || 0) - returnTaxable)

  // Tab sync
  const handleTabChange = useCallback((newTab) => {
    setTab(newTab)
    setSearchParams(newTab === 'rules' ? { tab: 'rules' } : {}, { replace: true })
  }, [setSearchParams])

  const handleMonthChange = useCallback((newMonth) => {
    setMonth(newMonth)
    // New month — existing cache slot auto-fetches
  }, [])

  const handleSimulate = async () => {
    if (!simPrice) { toast.error('Enter a price'); return }
    setSimLoading(true)
    try {
      const r = await gstApi.simulate(simPrice)
      setSimResult(r.data)
    } catch { toast.error('Simulation failed') }
    finally { setSimLoading(false) }
  }

  const handleAddRule = async () => {
    if (!ruleForm.gstPercent || !ruleForm.effectiveFrom) {
      toast.error('GST % and Effective Date required'); return
    }
    setSavingRule(true)
    try {
      await gstApi.createRule({
        name:          ruleForm.name,
        minPrice:      ruleForm.minPrice ? parseFloat(ruleForm.minPrice) : null,
        maxPrice:      ruleForm.maxPrice ? parseFloat(ruleForm.maxPrice) : null,
        gstPercent:    parseFloat(ruleForm.gstPercent),
        priority:      parseInt(ruleForm.priority) || 10,
        effectiveFrom: new Date(ruleForm.effectiveFrom).toISOString(),
        isActive:      true,
      })
      toast.success('GST Rule added')
      setShowAddRule(false)
      setRuleForm({ name: '', minPrice: '', maxPrice: '', gstPercent: '', priority: '10', effectiveFrom: '' })
      // ✅ Invalidate rules cache — next render re-fetches
      invalidateCache('gst-rules')
      refreshRules()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setSavingRule(false) }
  }

  const handleDeleteRule = async (id) => {
    if (!window.confirm('Delete this GST rule?')) return
    // ✅ Optimistic: remove from cache immediately
    setCacheData('gst-rules', rules.filter(r => r.id !== id))
    try {
      await gstApi.deleteRule(id)
      toast.success('Deleted')
    } catch {
      toast.error('Delete failed')
      refreshRules()  // rollback
    }
  }

  const handleExportGSTR1 = async () => {
    setExporting(true)
    try {
      const r = await gstApi.exportGSTR1(month, year)
      const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href = url; a.download = `GSTR1_${String(month).padStart(2,'0')}_${year}.json`
      a.click(); URL.revokeObjectURL(url)
      toast.success('GSTR-1 exported')
    } catch { toast.error('Export failed') }
    finally { setExporting(false) }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            GST Module
            <button onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg cursor-pointer">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">GST reports, rules engine, and filing support</p>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'report' && (
            <button onClick={handleExportGSTR1} disabled={exporting} className="btn-secondary text-xs gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-sm">download</span>
              {exporting ? 'Exporting...' : 'GSTR-1 JSON'}
            </button>
          )}
          <button onClick={tab === 'report' ? refreshReport : refreshRules}
            className="btn-ghost p-2 cursor-pointer" title="Refresh">
            <span className={`material-symbols-outlined text-sm ${(reportLoading || rulesLoading) ? 'animate-spin' : ''}`}>refresh</span>
          </button>
        </div>
      </div>

      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <p className="text-on-surface-variant text-xs leading-relaxed">
              GST Reports show CGST/SGST/IGST collected from sales, broken down per transaction.
              Net GST = Sales GST − Return GST. B2B sales tracked separately from B2C.
              March 2026 default: ≤₹2,500 per piece → 5% | &gt;₹2,500 per piece → 18%
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {[
          { key: 'report', label: 'GST Report',    icon: 'receipt_long' },
          { key: 'rules',  label: 'Rules Engine',  icon: 'rule_settings' },
          { key: 'sim',    label: 'Rate Simulator', icon: 'calculate' },
        ].map(t => (
          <button key={t.key} type="button" onClick={() => handleTabChange(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer flex items-center gap-1.5
              ${tab === t.key ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── GST REPORT ─── */}
      {tab === 'report' && (
        <div className="space-y-5">
          {/* Month/Year selectors */}
          <div className="flex items-center gap-3 flex-wrap">
            <select className="select-field w-auto" value={month} onChange={e => handleMonthChange(Number(e.target.value))}>
              {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
            <select className="select-field w-auto" value={year} onChange={e => setYear(Number(e.target.value))}>
              {[year - 1, year, year + 1].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          {reportError && !reportLoading && (
            <ErrorState message={reportError} onRetry={refreshReport} />
          )}

          {/* ✅ Net GST Summary — shows both gross and net */}
          {reportLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[1,2,3,4].map(i => (
                <div key={i} className="stat-card animate-pulse space-y-2">
                  <div className="h-6 w-20 bg-surface-container-high rounded" />
                  <div className="h-3 w-14 bg-surface-container-high rounded" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Taxable Value',  value: fmtINR(gd.taxableValue  || 0), color: 'text-on-surface' },
                  { label: 'Gross GST',      value: fmtINR(gd.totalGST || gd.cgst + gd.sgst || 0), color: 'text-tertiary' },
                  { label: 'Return GST',     value: fmtINR(returnGST),             color: 'text-error' },
                  { label: 'Net GST Payable',value: fmtINR(netGST),                color: 'text-primary' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="stat-card">
                    <p className={`text-xl font-extrabold ${color}`}>{value}</p>
                    <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
                  </div>
                ))}
              </div>

              {returnGST > 0 && (
                <div className="glass-card p-4 border-l-4 border-yellow-400/50 flex items-center gap-3">
                  <span className="material-symbols-outlined text-yellow-400">assignment_return</span>
                  <p className="text-on-surface-variant text-sm">
                    <strong className="text-on-surface">Return impact:</strong> ₹{fmtINR(returnGST)} GST reversed.
                    Net GST payable = <strong className="text-primary">{fmtINR(netGST)}</strong>
                  </p>
                </div>
              )}

              {/* CGST / SGST / IGST breakdown */}
              <div className="glass-card overflow-hidden">
                <div className="px-5 py-4 border-b border-outline-variant/10">
                  <h3 className="text-on-surface font-semibold text-sm">
                    GST Breakdown — {MONTHS[month - 1]} {year}
                  </h3>
                </div>
                {(!gd.cgst && !gd.sgst && !gd.totalGST) ? (
                  <div className="p-12 text-center space-y-3">
                    <span className="material-symbols-outlined text-4xl text-outline/20 block">account_balance</span>
                    <p className="text-outline text-sm">No GST data for {MONTHS[month - 1]} {year}</p>
                  </div>
                ) : (
                  <div className="p-5 grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                    {[
                      { label: 'CGST (2.5% / 9%)',   value: fmtINR(gd.cgst       || 0) },
                      { label: 'SGST (2.5% / 9%)',   value: fmtINR(gd.sgst       || 0) },
                      { label: 'IGST (5% / 18%)',    value: fmtINR(gd.igst       || 0) },
                      { label: 'Total Transactions', value: gd.totalTransactions  || gd.count || 0 },
                      { label: 'B2B Sales',          value: gd.b2bCount          || 0 },
                      { label: 'B2C Sales',          value: gd.b2cCount          || gd.totalTransactions || 0 },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <p className="text-outline text-[10px] uppercase tracking-wider">{label}</p>
                        <p className="text-on-surface font-semibold mt-0.5">{value}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Transaction table */}
              {(gd.transactions || gd.sales || []).length > 0 && (
                <div className="glass-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-outline-variant/10">
                    <h3 className="text-on-surface font-semibold text-sm">Transaction Ledger</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Invoice</th><th>Customer</th><th>Type</th>
                          <th>Taxable</th><th>GST</th><th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(gd.transactions || gd.sales || []).slice(0, 50).map((t, i) => (
                          <tr key={t.id || i}>
                            <td><span className="font-mono text-xs text-primary">{t.invoiceNo || '—'}</span></td>
                            <td className="text-on-surface text-xs">{t.customerName || '—'}</td>
                            <td>
                              <span className={`badge ${t.gstNumber ? 'badge-yellow' : 'badge-cyan'}`}>
                                {t.gstNumber ? 'B2B' : 'B2C'}
                              </span>
                            </td>
                            <td className="text-on-surface-variant text-xs">{fmtINR(t.taxableValue || t.subTotal)}</td>
                            <td className="text-tertiary text-xs">{fmtINR(t.totalGST || t.gstAmount)}</td>
                            <td><span className="text-primary font-semibold">{fmtINR(t.totalAmount)}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── GST RULES ─── */}
      {tab === 'rules' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <p className="text-on-surface-variant text-sm">
              Define GST rates by price range. Highest priority rule applies.
            </p>
            <button onClick={() => setShowAddRule(!showAddRule)} className="btn-primary cursor-pointer">
              <span className="material-symbols-outlined text-sm">{showAddRule ? 'close' : 'add'}</span>
              {showAddRule ? 'Cancel' : 'Add Rule'}
            </button>
          </div>

          {showAddRule && (
            <div className="glass-card p-5 animate-slide-up max-w-lg">
              <h3 className="font-bold text-on-surface mb-4 text-sm">New GST Rule</h3>
              <div className="space-y-3">
                <div>
                  <label className="label">Rule Name</label>
                  <input className="input-field" placeholder="e.g. Standard Rate"
                    value={ruleForm.name} onChange={e => setRuleForm(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Min Price (₹)</label>
                    <input type="number" className="input-field" placeholder="0"
                      value={ruleForm.minPrice} onChange={e => setRuleForm(p => ({ ...p, minPrice: e.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Max Price (₹)</label>
                    <input type="number" className="input-field" placeholder="No limit"
                      value={ruleForm.maxPrice} onChange={e => setRuleForm(p => ({ ...p, maxPrice: e.target.value }))} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">GST % *</label>
                    <input type="number" className="input-field" placeholder="e.g. 18"
                      value={ruleForm.gstPercent} onChange={e => setRuleForm(p => ({ ...p, gstPercent: e.target.value }))} />
                  </div>
                  <div>
                    <label className="label">Priority</label>
                    <input type="number" className="input-field" placeholder="10"
                      value={ruleForm.priority} onChange={e => setRuleForm(p => ({ ...p, priority: e.target.value }))} />
                  </div>
                </div>
                <div>
                  <label className="label">Effective From *</label>
                  <input type="date" className="input-field"
                    value={ruleForm.effectiveFrom} onChange={e => setRuleForm(p => ({ ...p, effectiveFrom: e.target.value }))} />
                </div>
                <button onClick={handleAddRule} disabled={savingRule} className="btn-primary w-full justify-center cursor-pointer">
                  {savingRule
                    ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                    : 'Save Rule'}
                </button>
              </div>
            </div>
          )}

          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10">
              <h3 className="text-on-surface font-semibold text-sm">Active GST Rules ({rules.length})</h3>
            </div>
            {rulesLoading ? (
              <table className="table"><SkeletonTable cols={6} rows={3} /></table>
            ) : rules.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <span className="material-symbols-outlined text-4xl text-outline/20 block">rule_settings</span>
                <p className="text-outline text-sm">No GST rules defined. Using March 2026 defaults.</p>
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr><th>Name</th><th>Price Range</th><th>GST %</th><th>Priority</th><th>Effective</th><th></th></tr>
                </thead>
                <tbody>
                  {rules.map(r => (
                    <tr key={r.id}>
                      <td className="text-on-surface text-xs font-medium">{r.name || '—'}</td>
                      <td className="text-on-surface-variant text-xs">
                        {r.minPrice != null ? `₹${r.minPrice}` : '—'} – {r.maxPrice != null ? `₹${r.maxPrice}` : '∞'}
                      </td>
                      <td><span className="badge badge-cyan">{r.gstPercent}%</span></td>
                      <td className="text-outline text-xs">{r.priority}</td>
                      <td className="text-outline text-xs">
                        {r.effectiveFrom ? format(new Date(r.effectiveFrom), 'dd MMM yyyy') : '—'}
                      </td>
                      <td>
                        <button onClick={() => handleDeleteRule(r.id)}
                          className="p-1.5 rounded hover:bg-error/10 text-outline hover:text-error transition-colors cursor-pointer">
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ── RATE SIMULATOR ─── */}
      {tab === 'sim' && (
        <div className="max-w-sm space-y-5">
          <div className="glass-card p-5 space-y-4">
            <h3 className="text-on-surface font-semibold text-sm">GST Rate Simulator</h3>
            <p className="text-on-surface-variant text-xs">Enter a unit selling price to see which GST rule applies.</p>
            <div>
              <label className="label">Unit Price (₹)</label>
              <input type="number" min={0} className="input-field" placeholder="e.g. 1500"
                value={simPrice} onChange={e => setSimPrice(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSimulate()} />
            </div>
            <button onClick={handleSimulate} disabled={simLoading || !simPrice}
              className="btn-primary w-full justify-center cursor-pointer">
              {simLoading
                ? <div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />
                : <><span className="material-symbols-outlined text-sm">calculate</span>Simulate</>}
            </button>

            {simResult && (
              <div className="bg-primary/5 border border-primary/15 rounded-xl p-4 space-y-2 text-xs animate-slide-up">
                <p className="text-outline text-[10px] uppercase tracking-wider mb-2">Simulation Result</p>
                {[
                  { label: 'Input Price',   value: `₹${simResult.price || simPrice}` },
                  { label: 'GST Rate',      value: `${simResult.gstPercent || simResult.rate || '—'}%` },
                  { label: 'GST Amount',    value: `₹${simResult.gstAmount || '—'}` },
                  { label: 'Rule Applied',  value: simResult.ruleName || 'Default' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-outline">{label}</span>
                    <span className="text-on-surface font-semibold">{value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
