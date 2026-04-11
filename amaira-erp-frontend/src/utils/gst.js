// utils/gst.js — Authoritative GST calculation module
// All frontend GST logic must go through these functions.
// Matches backend gst.service.js exactly.

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

export const fmtINR = (amount) =>
  `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// March 2026 GST rules: ≤₹2,500 → 5%, >₹2,500 → 18%
export const getGSTRate = (unitPrice) => unitPrice > 2500 ? 18 : 5

// ── Line item calculation ─────────────────────────────────
export const calcLineItem = ({
  unitPrice,
  quantity,
  itemDiscount = 0,
  gstRate,
  intraState = true,
}) => {
  const priceAfterDiscount = round2(Math.max(0, unitPrice - itemDiscount))
  const taxableValue       = round2(priceAfterDiscount * quantity)
  const gstAmount          = round2((taxableValue * gstRate) / 100)
  const cgst               = intraState ? round2(gstAmount / 2) : 0
  const sgst               = intraState ? round2(gstAmount / 2) : 0
  const igst               = intraState ? 0 : gstAmount
  const finalAmount        = round2(taxableValue + gstAmount)

  return {
    unitPrice, quantity, itemDiscount,
    priceAfterDiscount, taxableValue,
    gstRate, gstAmount, cgst, sgst, igst,
    finalAmount,
  }
}

// ── Full bill calculation ────────────────────────────────
export const calcBill = ({
  items,
  billDiscount    = 0,
  customCharges   = 0,
  deliveryCharges = 0,
  intraState      = true,
}) => {
  const lineItems     = items.map(i => calcLineItem({ ...i, intraState }))
  const subTotal      = round2(lineItems.reduce((s, i) => s + i.taxableValue, 0))
  const totalGST      = round2(lineItems.reduce((s, i) => s + i.gstAmount,   0))
  const totalCGST     = round2(lineItems.reduce((s, i) => s + i.cgst,        0))
  const totalSGST     = round2(lineItems.reduce((s, i) => s + i.sgst,        0))
  const totalIGST     = round2(lineItems.reduce((s, i) => s + i.igst,        0))
  const itemsTotal    = round2(lineItems.reduce((s, i) => s + i.finalAmount,  0))
  const totalAmount   = round2(Math.max(0, itemsTotal - billDiscount + customCharges + deliveryCharges))

  return {
    lineItems,
    subTotal, totalGST,
    totalCGST, totalSGST, totalIGST,
    itemsTotal, totalAmount,
    billDiscount, customCharges, deliveryCharges,
  }
}

// ── Return refund calculation ────────────────────────────
// ✅ FIX: Returns net amounts that REDUCE sale totals in reports
// Each returnItem: { saleItem: { finalAmount, gstAmount, quantity }, returnQty }
export const calcReturnRefund = (returnItems) => {
  let refundAmount  = 0
  let refundGST     = 0
  let refundTaxable = 0

  for (const { saleItem, returnQty } of returnItems) {
    if (!saleItem || !returnQty || returnQty <= 0) continue

    // Pro-rate per unit from the original sale item
    const perUnit = saleItem.quantity > 0
      ? {
          final:   round2(saleItem.finalAmount / saleItem.quantity),
          gst:     round2(saleItem.gstAmount   / saleItem.quantity),
          taxable: round2((saleItem.finalAmount - saleItem.gstAmount) / saleItem.quantity),
        }
      : { final: 0, gst: 0, taxable: 0 }

    refundAmount  = round2(refundAmount  + perUnit.final   * returnQty)
    refundGST     = round2(refundGST     + perUnit.gst     * returnQty)
    refundTaxable = round2(refundTaxable + perUnit.taxable  * returnQty)
  }

  return {
    refundAmount:  round2(refundAmount),
    refundGST:     round2(refundGST),
    refundTaxable: round2(refundTaxable),
  }
}

// ── Net reporting helpers ──────────────────────────────────
// ✅ FIX: These ensure Reports show NET values (sales minus returns)
// allSales: Sale[] from cache — each sale has .items[] and optionally .returns[]

export function computeNetSalesReport(allSales, period) {
  const { from, to } = getPeriodRange(period)

  // Filter sales in the period
  const salesInPeriod = (allSales || []).filter(s => {
    const d = new Date(s.saleDate || s.createdAt)
    return d >= from && d <= to
  })

  // Gross sale totals
  const grossRevenue = round2(salesInPeriod.reduce((s, sale) => s + (sale.totalAmount ?? 0), 0))
  const grossGST     = round2(salesInPeriod.reduce((s, sale) =>
    s + (sale.items || []).reduce((ss, i) => ss + (i.gstAmount || 0), 0), 0))
  const grossTaxable = round2(salesInPeriod.reduce((s, sale) =>
    s + (sale.items || []).reduce((ss, i) => ss + (i.taxableValue || (i.finalAmount - i.gstAmount) || 0), 0), 0))

  // Return totals (from returns attached to sales in period)
  let returnRevenue = 0
  let returnGST     = 0
  let returnTaxable = 0

  salesInPeriod.forEach(sale => {
    // Returns may be embedded as sale.returns[] or sale.returnItems[]
    const rets = sale.returns || sale.returnItems || []
    rets.forEach(ret => {
      // Each return item: { quantity, saleItem: { finalAmount, gstAmount, quantity } }
      const items = ret.items || ret.returnItems || []
      items.forEach(ri => {
        const saleItem = ri.saleItem || ri
        const qty      = ri.quantity || ri.returnQty || 0
        if (qty > 0 && saleItem.quantity > 0) {
          returnRevenue = round2(returnRevenue + (saleItem.finalAmount / saleItem.quantity) * qty)
          returnGST     = round2(returnGST     + (saleItem.gstAmount   / saleItem.quantity) * qty)
          returnTaxable = round2(returnTaxable + ((saleItem.finalAmount - saleItem.gstAmount) / saleItem.quantity) * qty)
        }
      })
    })
  })

  // ✅ Net = Gross - Returns
  const netRevenue = round2(grossRevenue - returnRevenue)
  const netGST     = round2(grossGST     - returnGST)
  const netTaxable = round2(grossTaxable - returnTaxable)

  // Group by date for chart
  const byDate = {}
  salesInPeriod.forEach(sale => {
    const key = formatDateKey(new Date(sale.saleDate || sale.createdAt))
    if (!byDate[key]) byDate[key] = { date: key, revenue: 0, orders: 0, gst: 0, returns: 0 }
    byDate[key].revenue += sale.totalAmount ?? 0
    byDate[key].orders  += 1
    byDate[key].gst     += (sale.items || []).reduce((ss, i) => ss + (i.gstAmount || 0), 0)
  })

  return {
    // Gross (before returns)
    grossRevenue,  grossGST,  grossTaxable,
    grossOrders:   salesInPeriod.length,
    // Returns
    returnRevenue, returnGST, returnTaxable,
    // ✅ Net (what matters for reports)
    netRevenue,    netGST,    netTaxable,
    netOrders:     salesInPeriod.length,
    totalRevenue:  netRevenue,   // backward-compat alias
    totalOrders:   salesInPeriod.length,
    totalGST:      netGST,       // backward-compat alias
    // Chart data
    salesByDate: Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)),
    _clientSide: true,
    _period:     period,
    _from:       from.toISOString(),
    _to:         to.toISOString(),
  }
}

// ── Date helpers ─────────────────────────────────────────
import {
  startOfDay, endOfDay, startOfWeek, endOfWeek,
  startOfMonth, endOfMonth, startOfQuarter, endOfQuarter,
  startOfYear, endOfYear, format as dateFnsFormat,
} from 'date-fns'

export function getPeriodRange(period) {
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

function formatDateKey(date) {
  try { return dateFnsFormat(date, 'dd MMM') } catch { return '—' }
}

// ── GST validation ───────────────────────────────────────
// Use in tests and debug panels
export function validateGSTConsistency(sale) {
  const issues = []
  const items  = sale.items || []

  items.forEach((item, idx) => {
    const expectedGST = round2((item.taxableValue || 0) * (item.gstPercent || 0) / 100)
    if (Math.abs((item.gstAmount || 0) - expectedGST) > 0.02) {
      issues.push(`Item ${idx}: gstAmount ${item.gstAmount} ≠ expected ${expectedGST}`)
    }
    const expectedFinal = round2((item.taxableValue || 0) + (item.gstAmount || 0))
    if (Math.abs((item.finalAmount || 0) - expectedFinal) > 0.02) {
      issues.push(`Item ${idx}: finalAmount ${item.finalAmount} ≠ expected ${expectedFinal}`)
    }
  })

  const sumGST   = round2(items.reduce((s, i) => s + (i.gstAmount || 0), 0))
  const sumFinal = round2(items.reduce((s, i) => s + (i.finalAmount || 0), 0))

  return {
    isValid: issues.length === 0,
    issues,
    computed: { sumGST, sumFinal },
    stored:   { totalAmount: sale.totalAmount, billDiscount: sale.billDiscount || 0 },
  }
}
