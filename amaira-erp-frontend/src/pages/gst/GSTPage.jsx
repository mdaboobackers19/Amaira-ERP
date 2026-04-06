// ✅ FIXED: GSTPage.jsx
// Fix: "GST Rules Engine" from profile dropdown navigates to /gst?tab=rules
//      but tab was hardcoded to 'report' on mount — it ignored the URL param
// Fix: Added useSearchParams to read ?tab= from URL and initialize tab state from it

import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { gstApi } from '../../services/api'
import toast from 'react-hot-toast'
import { format } from 'date-fns'

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December'
]

const HELP_TEXT = `GST Reports show CGST/SGST/IGST collected from sales, broken down per transaction.
• B2B sales (customer with GSTIN) are tracked separately from B2C.
• GST Rules Engine lets you define dynamic rates by price range — no hardcoding.
• March 2026 default: ≤₹2,500 per piece → 5% | >₹2,500 per piece → 18%`

export default function GSTPage() {
  const now = new Date()
  // ✅ FIX: Read ?tab= from URL so profile dropdown link /gst?tab=rules works
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'rules' ? 'rules' : 'report'

  const [month,        setMonth]        = useState(now.getMonth() + 1)
  const [year,         setYear]         = useState(now.getFullYear())
  const [gstData,      setGstData]      = useState(null)
  const [loading,      setLoading]      = useState(true)
  const [tab,          setTab]          = useState(initialTab)
  const [showHelp,     setShowHelp]     = useState(false)

  // Rules state
  const [rules,        setRules]        = useState([])
  const [rulesLoading, setRulesLoading] = useState(false)
  const [showAddRule,  setShowAddRule]  = useState(false)
  const [ruleForm,     setRuleForm]     = useState({
    name: '', minPrice: '', maxPrice: '', gstPercent: '', priority: '10', effectiveFrom: ''
  })
  const [savingRule,   setSavingRule]   = useState(false)
  const [simPrice,     setSimPrice]     = useState('')
  const [simResult,    setSimResult]    = useState(null)
  const [simLoading,   setSimLoading]   = useState(false)
  const [exportingGSTR1, setExportingGSTR1] = useState(false)

  useEffect(() => { fetchReport() }, [month, year])
  useEffect(() => {
    if (tab === 'rules') fetchRules()
    // Sync URL param when tab changes
    setSearchParams(tab === 'rules' ? { tab: 'rules' } : {}, { replace: true })
  }, [tab])

  const fetchReport = async () => {
    setLoading(true)
    try {
      const r = await gstApi.getReport(month, year)
      setGstData(r.data)
    } catch { toast.error('Failed to load GST report') }
    finally { setLoading(false) }
  }

  const fetchRules = async () => {
    setRulesLoading(true)
    try {
      const r = await gstApi.getRules()
      setRules(r.data || [])
    } catch { toast.error('Failed to load GST rules') }
    finally { setRulesLoading(false) }
  }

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
      fetchRules()
    } catch (e) { toast.error(e.response?.data?.message || 'Failed') }
    finally { setSavingRule(false) }
  }

  const handleDeleteRule = async (id) => {
    if (!window.confirm('Delete this GST rule?')) return
    try {
      await gstApi.deleteRule(id)
      toast.success('Deleted')
      fetchRules()
    } catch { toast.error('Delete failed') }
  }

  const handleExportGSTR1 = async () => {
    setExportingGSTR1(true)
    try {
      const r = await gstApi.exportGSTR1(month, year)
      const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href     = url
      a.download = `GSTR1_${String(month).padStart(2,'0')}_${year}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('GSTR-1 exported')
    } catch { toast.error('Export failed') }
    finally { setExportingGSTR1(false) }
  }

  const gd = gstData || {}

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── Header ─── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            GST Module
            <button onClick={() => setShowHelp(!showHelp)}
              className="text-outline hover:text-primary transition-colors p-1 rounded-lg">
              <span className="material-symbols-outlined text-base">help_outline</span>
            </button>
          </h1>
          <p className="page-subtitle">GST reports, rules engine, and filing support</p>
        </div>
        <div className="flex items-center gap-2">
          {tab === 'report' && (
            <button onClick={handleExportGSTR1} disabled={exportingGSTR1} className="btn-secondary text-xs gap-1.5">
              <span className="material-symbols-outlined text-sm">download</span>
              {exportingGSTR1 ? 'Exporting...' : 'GSTR-1 JSON'}
            </button>
          )}
          <button onClick={tab === 'report' ? fetchReport : fetchRules} className="btn-ghost p-2" title="Refresh">
            <span className="material-symbols-outlined text-sm">refresh</span>
          </button>
        </div>
      </div>

      {/* ── Help ─── */}
      {showHelp && (
        <div className="glass-card p-4 border-l-4 border-primary/50 animate-slide-up">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-primary mt-0.5">info</span>
            <div>
              <p className="text-on-surface text-sm font-semibold mb-1">GST Module</p>
              <p className="text-on-surface-variant text-xs whitespace-pre-line leading-relaxed">{HELP_TEXT}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Tabs ─── */}
      <div className="flex gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant/15 w-fit">
        {[
          { key: 'report', icon: 'account_balance', label: 'GST Report' },
          { key: 'rules',  icon: 'rule_settings',   label: 'Rules Engine' },
        ].map(({ key, icon, label }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2
              ${tab === key ? 'bg-primary/15 text-primary border border-primary/25' : 'text-on-surface-variant hover:text-on-surface'}`}>
            <span className="material-symbols-outlined text-sm">{icon}</span>
            {label}
          </button>
        ))}
      </div>

      {/* ══════════════ REPORT TAB ══════════════ */}
      {tab === 'report' && (
        <>
          {/* Period selector */}
          <div className="flex items-center gap-3 flex-wrap">
            <select className="select-field py-2 text-sm w-auto"
              value={month} onChange={e => setMonth(Number(e.target.value))}>
              {MONTHS.map((m, i) => <option key={i} value={i+1}>{m}</option>)}
            </select>
            <select className="select-field py-2 text-sm w-auto"
              value={year} onChange={e => setYear(Number(e.target.value))}>
              {[2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <button onClick={fetchReport} disabled={loading} className="btn-primary text-xs px-4 py-2 gap-1.5">
              <span className="material-symbols-outlined text-sm">search</span>
              {loading ? 'Loading...' : 'Load Report'}
            </button>
          </div>

          {loading ? (
            <div className="glass-card p-12 text-center">
              <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto mb-3" />
              <p className="text-outline text-sm">Loading GST data...</p>
            </div>
          ) : !gstData ? (
            <div className="glass-card p-12 text-center text-outline text-sm">No data for selected period</div>
          ) : (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Output GST',     value: `₹${(gd.outputGST||0).toFixed(2)}`,    color: 'text-primary' },
                  { label: 'Input GST (ITC)',value: `₹${(gd.inputGST||0).toFixed(2)}`,     color: 'text-tertiary' },
                  { label: 'GST Payable',    value: `₹${(gd.payableGST||0).toFixed(2)}`,   color: 'text-error' },
                  { label: 'Carry Forward',  value: `₹${(gd.carryForward||0).toFixed(2)}`, color: 'text-emerald-400' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="stat-card">
                    <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
                    <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
                  </div>
                ))}
              </div>

              {/* CGST / SGST / IGST breakdown */}
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: 'CGST (Output)',  value: gd.outputCGST || gd.totalCGST || 0, color: 'text-primary' },
                  { label: 'SGST (Output)',  value: gd.outputSGST || gd.totalSGST || 0, color: 'text-secondary' },
                  { label: 'IGST (Output)',  value: gd.outputIGST || gd.totalIGST || 0, color: 'text-tertiary' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="glass-card p-4 text-center">
                    <p className={`text-xl font-bold ${color}`}>₹{(value||0).toFixed(2)}</p>
                    <p className="text-on-surface-variant text-xs mt-0.5">{label}</p>
                  </div>
                ))}
              </div>

              {/* Filing info */}
              <div className="glass-card p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary">verified</span>
                </div>
                <div>
                  <p className="text-on-surface font-semibold text-sm">{gd.filingType || 'GST Filing Status'}</p>
                  <p className="text-on-surface-variant text-xs mt-0.5">
                    Annual Turnover: ₹{(gd.annualTurnover || 0).toLocaleString('en-IN')} ·
                    B2B: ₹{(gd.b2bRevenue || 0).toLocaleString('en-IN')} ·
                    B2C: ₹{(gd.b2cRevenue || 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <button onClick={handleExportGSTR1} disabled={exportingGSTR1}
                  className="ml-auto btn-secondary text-xs gap-1.5">
                  <span className="material-symbols-outlined text-sm">download</span>
                  Export GSTR-1
                </button>
              </div>

              {/* Transactions table */}
              {(gd.transactions || []).length > 0 && (
                <div className="glass-card overflow-hidden">
                  <div className="px-5 py-4 border-b border-outline-variant/10">
                    <h3 className="text-on-surface font-semibold text-sm">
                      Transactions ({gd.transactions.length})
                    </h3>
                  </div>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Invoice</th><th>Customer</th><th>Type</th>
                        <th>Taxable</th><th>CGST</th><th>SGST</th><th>Total</th><th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gd.transactions.slice(0, 50).map((t, i) => (
                        <tr key={i}>
                          <td><span className="text-primary font-mono text-xs">{t.invoiceNo}</span></td>
                          <td>
                            <p className="text-on-surface text-xs">{t.customerName}</p>
                            {t.gstNumber && <p className="text-outline text-[10px]">{t.gstNumber}</p>}
                          </td>
                          <td>
                            <span className={`badge ${t.saleType==='B2B'?'badge-yellow':'badge-cyan'}`}>
                              {t.saleType}
                            </span>
                          </td>
                          <td className="text-xs">₹{(t.taxableAmount||0).toFixed(2)}</td>
                          <td className="text-xs text-primary">₹{(t.cgst||0).toFixed(2)}</td>
                          <td className="text-xs text-primary">₹{(t.sgst||0).toFixed(2)}</td>
                          <td className="text-xs font-semibold">₹{(t.totalAmount||0).toFixed(2)}</td>
                          <td className="text-outline text-xs">
                            {t.saleDate ? format(new Date(t.saleDate), 'dd MMM yy') : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ══════════════ RULES ENGINE TAB ══════════════ */}
      {tab === 'rules' && (
        <div className="space-y-5">

          {/* ── Simulate price ─── */}
          <div className="glass-card p-5">
            <h3 className="text-on-surface font-semibold text-sm mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-base">calculate</span>
              Simulate GST Rate
            </h3>
            <div className="flex items-end gap-3">
              <div className="flex-1 max-w-xs">
                <label className="label">Enter Selling Price (₹)</label>
                <input type="number" min={0} className="input-field" placeholder="e.g. 1500"
                  value={simPrice} onChange={e => setSimPrice(e.target.value)} />
              </div>
              <button onClick={handleSimulate} disabled={simLoading} className="btn-primary px-5 py-2 gap-2">
                <span className="material-symbols-outlined text-sm">play_arrow</span>
                {simLoading ? 'Simulating...' : 'Simulate'}
              </button>
            </div>
            {simResult && (
              <div className="mt-4 p-4 bg-primary/5 border border-primary/15 rounded-xl flex items-center gap-4 animate-slide-up">
                <span className="material-symbols-outlined text-primary text-2xl">check_circle</span>
                <div>
                  <p className="text-on-surface font-semibold">
                    ₹{simResult.price} → GST Rate: <span className="text-primary">{simResult.gstPercent}%</span>
                  </p>
                  <p className="text-on-surface-variant text-xs mt-0.5">
                    GST Amount: ₹{simResult.gstAmount?.toFixed(2)} ·
                    Rule: {simResult.ruleName || 'Default'} ·
                    Source: {simResult.source || 'Rules Engine'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* ── Rules table ─── */}
          <div className="glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between">
              <div>
                <h3 className="text-on-surface font-semibold text-sm">Active GST Rules</h3>
                <p className="text-outline text-xs mt-0.5">
                  Rules are matched in priority order. Lower number = higher priority.
                </p>
              </div>
              {/* ✅ FIX: Correct icon (add not ×) */}
              <button onClick={() => setShowAddRule(!showAddRule)} className="btn-primary text-xs gap-1.5">
                <span className="material-symbols-outlined text-sm">{showAddRule ? 'close' : 'add'}</span>
                {showAddRule ? 'Cancel' : 'Add Rule'}
              </button>
            </div>

            {/* Add rule form */}
            {showAddRule && (
              <div className="px-5 py-4 border-b border-outline-variant/10 bg-surface-container/30 animate-slide-up">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
                  {[
                    { label:'Rule Name',      key:'name',          type:'text',   ph:'e.g. Standard Apparel 5%' },
                    { label:'Min Price (₹)',  key:'minPrice',      type:'number', ph:'e.g. 0' },
                    { label:'Max Price (₹)',  key:'maxPrice',      type:'number', ph:'e.g. 2500' },
                    { label:'GST Rate (%)',   key:'gstPercent',    type:'number', ph:'5 or 18' },
                    { label:'Priority',       key:'priority',      type:'number', ph:'1–100 (lower = higher priority)' },
                    { label:'Effective From', key:'effectiveFrom', type:'date',   ph:'' },
                  ].map(({ label, key, type, ph }) => (
                    <div key={key}>
                      <label className="label">{label}</label>
                      <input type={type} className="input-field text-sm" placeholder={ph}
                        value={ruleForm[key]}
                        onChange={e => setRuleForm(p => ({ ...p, [key]: e.target.value }))} />
                    </div>
                  ))}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowAddRule(false)} className="btn-secondary text-xs">Cancel</button>
                  <button onClick={handleAddRule} disabled={savingRule} className="btn-primary text-xs gap-1.5">
                    {savingRule ? 'Saving...' : <><span className="material-symbols-outlined text-sm">save</span>Save Rule</>}
                  </button>
                </div>
              </div>
            )}

            {rulesLoading ? (
              <div className="p-8 text-center text-outline text-sm">Loading rules...</div>
            ) : rules.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <span className="material-symbols-outlined text-5xl text-outline/20 block">rule_settings</span>
                <p className="text-outline text-sm">No GST rules configured</p>
                <p className="text-on-surface-variant text-xs">
                  The default rule applies: ≤₹2,500 → 5%, &gt;₹2,500 → 18%
                </p>
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Priority</th><th>Name</th><th>Price Range</th>
                    <th>GST Rate</th><th>HSN Code</th><th>Effective From</th><th>Status</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map(rule => (
                    <tr key={rule.id}>
                      <td>
                        <span className="text-primary font-bold text-sm">{rule.priority}</span>
                      </td>
                      <td className="text-on-surface text-xs font-medium">{rule.name}</td>
                      <td className="text-on-surface-variant text-xs">
                        {rule.minPrice != null ? `₹${rule.minPrice}` : '—'} —
                        {rule.maxPrice != null ? ` ₹${rule.maxPrice}` : ' ∞'}
                      </td>
                      <td>
                        <span className={`badge ${rule.gstPercent >= 18 ? 'badge-orange' : 'badge-cyan'}`}>
                          {rule.gstPercent}%
                        </span>
                      </td>
                      <td className="text-outline text-xs font-mono">{rule.hsnCode || '—'}</td>
                      <td className="text-outline text-xs">
                        {rule.effectiveFrom ? format(new Date(rule.effectiveFrom), 'dd MMM yyyy') : '—'}
                      </td>
                      <td>
                        <span className={`badge ${rule.isActive ? 'badge-green' : 'badge-red'}`}>
                          {rule.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        <button onClick={() => handleDeleteRule(rule.id)}
                          className="p-1.5 rounded hover:bg-error/10 text-outline hover:text-error transition-colors">
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Default rule notice */}
          <div className="glass-card p-4 border-l-4 border-yellow-400/50">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-yellow-400 mt-0.5">warning</span>
              <div>
                <p className="text-on-surface text-sm font-semibold">March 2026 Statutory Default</p>
                <p className="text-on-surface-variant text-xs mt-1 leading-relaxed">
                  If no rule matches, the system applies the statutory default:
                  <strong> ≤₹2,500 per piece → 5% GST</strong> and
                  <strong> &gt;₹2,500 per piece → 18% GST</strong>.
                  Create a custom rule above to override this for specific price ranges.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
