// ✅ FIXED: report.controller.js
// Fixes applied over original:
//   1. saleDate.toISOString() crash → safe saleEffectiveDate() helper
//   2. Returns properly subtracted from revenue
//   3. Return model has NO createdAt → uses only returnDate filter
//   4. getGSTFilingEligibility restored (was accidentally removed in previous fix)
//   5. Dead stock uses req.branchId correctly
//   6. All date filters use OR [saleDate, createdAt] fallback

import prisma from "../lib/prisma.js";

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// ✅ Safe: Sale has both saleDate and createdAt; use whichever is set
const saleEffectiveDate = (sale) => sale.saleDate || sale.createdAt || new Date();

const getDateRange = (type, from, to) => {
  const now = new Date();
  switch (type) {
    case "daily":
      return { start: new Date(now.getFullYear(), now.getMonth(), now.getDate()), end: new Date() };
    case "weekly": {
      const s = new Date(); s.setDate(now.getDate() - now.getDay()); s.setHours(0,0,0,0);
      return { start: s, end: new Date() };
    }
    case "monthly":
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date() };
    case "quarterly": {
      const q = Math.floor(now.getMonth() / 3);
      return { start: new Date(now.getFullYear(), q * 3, 1), end: new Date() };
    }
    case "yearly":
      return { start: new Date(now.getFullYear(), 0, 1), end: new Date() };
    case "custom":
      return { start: new Date(from), end: new Date(to) };
    default:
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date() };
  }
};

const saleDateFilter = (start, end) => ({
  OR: [
    { saleDate:  { gte: start, lte: end } },
    { createdAt: { gte: start, lte: end } },
  ],
});

/* ─── SALES REPORT ─── */
export const getSalesReport = async (req, res) => {
  try {
    const { type = "monthly", from, to } = req.query;
    const branchId = req.branchId;
    const { start, end } = getDateRange(type, from, to);

    const [sales, returns] = await Promise.all([
      prisma.sale.findMany({
        where: { branchId, ...saleDateFilter(start, end) },
        include: { items: true, payments: true },
        orderBy: { createdAt: "asc" },
      }),
      // ✅ Return model has NO createdAt — only returnDate
      prisma.return.findMany({
        where: { sale: { branchId }, returnDate: { gte: start, lte: end } },
      }).catch(() => []),
    ]);

    const totalReturnAmount = returns.reduce((s, r) => s + (r.refundAmount || 0), 0);
    const totalRevenue      = sales.reduce((s, sale) => s + sale.totalAmount, 0);
    const netRevenue        = round2(totalRevenue - totalReturnAmount);
    const totalSales        = sales.length;
    const avgSaleValue      = totalSales > 0 ? totalRevenue / totalSales : 0;
    const totalGST          = sales.reduce((s, sale) =>
      s + sale.items.reduce((ss, i) => ss + (i.gstAmount || 0), 0), 0);

    // ✅ FIX: safe date — won't crash on null saleDate
    const dailyMap = {};
    for (const sale of sales) {
      const d   = saleEffectiveDate(sale);
      const day = d.toISOString().split("T")[0];
      if (!dailyMap[day]) dailyMap[day] = { date: day, revenue: 0, count: 0 };
      dailyMap[day].revenue += sale.totalAmount;
      dailyMap[day].count   += 1;
    }
    const daily = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

    const paymentBreakdown = {};
    for (const sale of sales) {
      for (const p of (sale.payments || [])) {
        paymentBreakdown[p.method] = (paymentBreakdown[p.method] || 0) + p.amount;
      }
    }

    return res.json({
      from: start, to: end, type,
      summary: {
        totalSales,
        totalRevenue:      round2(totalRevenue),
        totalReturnAmount: round2(totalReturnAmount),
        netRevenue,
        avgSaleValue:      round2(avgSaleValue),
        totalGST:          round2(totalGST),
        returns:           returns.length,
      },
      daily,
      paymentBreakdown,
      sales: sales.map(s => ({
        invoiceNo: s.invoiceNo,
        date:      saleEffectiveDate(s),
        customer:  s.customerName,
        total:     s.totalAmount,
        itemCount: s.items.length,
      })),
    });
  } catch (err) {
    console.error("getSalesReport:", err);
    return res.status(500).json({ message: "Report generation failed" });
  }
};

/* ─── PROFIT REPORT ─── */
export const getProfitReport = async (req, res) => {
  try {
    const { type = "monthly", from, to } = req.query;
    const branchId = req.branchId;
    const { start, end } = getDateRange(type, from, to);

    const [sales, expenses, returns] = await Promise.all([
      prisma.sale.findMany({
        where: { branchId, ...saleDateFilter(start, end) },
        include: { items: { include: { variant: true } } },
      }),
      prisma.expense.findMany({
        where: {
          branchId,
          OR: [
            { expenseDate: { gte: start, lte: end } },
            { createdAt:   { gte: start, lte: end } },
          ],
        },
      }),
      prisma.return.findMany({
        where: { sale: { branchId }, returnDate: { gte: start, lte: end } },
      }).catch(() => []),
    ]);

    let totalRevenue = 0, totalCost = 0, totalGST = 0;
    for (const sale of sales) {
      for (const item of sale.items) {
        totalRevenue += item.finalAmount;
        totalCost    += (item.variant?.costPrice || 0) * item.quantity;
        totalGST     += item.gstAmount || 0;
      }
    }

    const totalReturns  = returns.reduce((s, r) => s + (r.refundAmount || 0), 0);
    const netRevenue    = round2(totalRevenue - totalReturns);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const grossProfit   = netRevenue - totalCost;
    const netProfit     = grossProfit - totalExpenses;
    const margin        = netRevenue > 0 ? ((netProfit / netRevenue) * 100).toFixed(2) : 0;

    return res.json({
      from: start, to: end, type,
      summary: {
        revenue:      round2(totalRevenue),
        returns:      round2(totalReturns),
        netRevenue,
        cogs:         round2(totalCost),
        grossProfit:  round2(grossProfit),
        expenses:     round2(totalExpenses),
        netProfit:    round2(netProfit),
        margin:       parseFloat(margin),
        totalGST:     round2(totalGST),
      },
      expenseBreakdown: expenses.reduce((acc, e) => {
        acc[e.category] = (acc[e.category] || 0) + e.amount;
        return acc;
      }, {}),
    });
  } catch (err) {
    console.error("getProfitReport:", err);
    return res.status(500).json({ message: "Report generation failed" });
  }
};

/* ─── PRODUCT ANALYTICS ─── */
export const getSalesAnalytics = async (req, res) => {
  try {
    const { type = "monthly", from, to } = req.query;
    const branchId = req.branchId;
    const { start, end } = getDateRange(type, from, to);

    const sales = await prisma.sale.findMany({
      where: { branchId, ...saleDateFilter(start, end) },
      include: {
        items: {
          include: {
            variant: { include: { product: { include: { brand: true, category: true } } } },
          },
        },
      },
    });

    const productMap  = {};
    const categoryMap = {};
    const brandMap    = {};

    for (const sale of sales) {
      for (const item of sale.items) {
        const product  = item.variant?.product;
        const brand    = product?.brand;
        const category = product?.category;
        if (product) {
          if (!productMap[product.id]) productMap[product.id] = { name: product.name, qty: 0, revenue: 0 };
          productMap[product.id].qty     += item.quantity;
          productMap[product.id].revenue += item.finalAmount;
        }
        if (brand) {
          if (!brandMap[brand.id]) brandMap[brand.id] = { name: brand.name, qty: 0, revenue: 0 };
          brandMap[brand.id].qty     += item.quantity;
          brandMap[brand.id].revenue += item.finalAmount;
        }
        if (category) {
          if (!categoryMap[category.id]) categoryMap[category.id] = { name: category.name, qty: 0, revenue: 0 };
          categoryMap[category.id].qty     += item.quantity;
          categoryMap[category.id].revenue += item.finalAmount;
        }
      }
    }

    return res.json({
      from: start, to: end, type,
      summary: {
        totalProducts: Object.keys(productMap).length,
        totalRevenue:  round2(Object.values(productMap).reduce((s, p) => s + p.revenue, 0)),
      },
      topSellingProducts: Object.values(productMap).sort((a, b) => b.qty - a.qty).slice(0, 10),
      topBrands:          Object.values(brandMap).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
      categoryReport:     Object.values(categoryMap).sort((a, b) => b.revenue - a.revenue),
    });
  } catch (err) {
    console.error("getSalesAnalytics:", err);
    return res.status(500).json({ message: "Report generation failed" });
  }
};

/* ─── DEAD STOCK ─── */
export const getDeadStockReport = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const branchId = req.branchId;
    const cutoff   = new Date();
    cutoff.setDate(cutoff.getDate() - parseInt(days));

    const recentSaleItems = await prisma.saleItem.findMany({
      where: {
        sale: {
          branchId,
          OR: [
            { saleDate:  { gte: cutoff } },
            { createdAt: { gte: cutoff } },
          ],
        },
      },
      select: { variantId: true },
    });
    const recentVariantIds = new Set(recentSaleItems.map(i => i.variantId));

    const allStock = await prisma.branchStock.findMany({
      where: { branchId, stockQty: { gt: 0 } },
      include: {
        variant: { include: { product: { include: { brand: true, category: true } } } },
      },
    });

    const deadStock = allStock
      .filter(s => !recentVariantIds.has(s.variantId))
      .map(s => ({
        variantId:  s.variantId,
        barcode:    s.variant.barcode,
        product:    s.variant.product?.name,
        brand:      s.variant.product?.brand?.name,
        size:       s.variant.size,
        color:      s.variant.color,
        stockQty:   s.stockQty,
        costPrice:  s.variant.costPrice,
        stockValue: round2(s.stockQty * s.variant.costPrice),
      }))
      .sort((a, b) => b.stockValue - a.stockValue);

    return res.json({
      days: parseInt(days),
      deadStock,
      summary: {
        count:      deadStock.length,
        totalValue: round2(deadStock.reduce((s, i) => s + i.stockValue, 0)),
      },
    });
  } catch (err) {
    console.error("getDeadStockReport:", err);
    return res.status(500).json({ message: "Dead stock report failed" });
  }
};

/* ─── GST FILING ELIGIBILITY ─── */
// ✅ RESTORED: was accidentally removed in previous fix version
export const getGSTFilingEligibility = async (req, res) => {
  try {
    const branchId    = req.branchId;
    const startOfYear = new Date(new Date().getFullYear(), 0, 1);
    const agg         = await prisma.sale.aggregate({
      _sum:  { totalAmount: true },
      where: {
        branchId,
        OR: [
          { saleDate:  { gte: startOfYear } },
          { createdAt: { gte: startOfYear } },
        ],
      },
    });
    const turnover = agg._sum.totalAmount || 0;
    return res.json({
      financialYearTurnover: round2(turnover),
      filingType:
        turnover > 50000000
          ? "Monthly Filing Required (GSTR-1 + GSTR-3B)"
          : "Quarterly Filing Eligible (QRMP Scheme)",
    });
  } catch (err) {
    console.error("getGSTFilingEligibility:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GST SUMMARY ─── */
export const getGSTSummary = async (req, res) => {
  try {
    const { type = "monthly", from, to } = req.query;
    const branchId = req.branchId;
    const { start, end } = getDateRange(type, from, to);

    const sales = await prisma.sale.findMany({
      where: { branchId, ...saleDateFilter(start, end) },
      include: { items: true },
    });

    // ✅ Return model has NO createdAt — only returnDate
    const returns = await prisma.return.findMany({
      where: { sale: { branchId }, returnDate: { gte: start, lte: end } },
      include: { items: { include: { saleItem: true } } },
    }).catch(() => []);

    let outputCGST = 0, outputSGST = 0, outputIGST = 0, taxableRevenue = 0;
    for (const sale of sales) {
      const intraState = !sale.state || sale.state.toLowerCase() === "tamil nadu";
      for (const item of sale.items) {
        const gst = item.gstAmount || 0;
        if (intraState) { outputCGST += gst / 2; outputSGST += gst / 2; }
        else              outputIGST += gst;
        taxableRevenue += (item.finalAmount - gst);
      }
    }

    let returnGST = 0;
    for (const ret of returns) {
      for (const ri of ret.items) {
        if (!ri.saleItem) continue;
        returnGST += (ri.saleItem.gstAmount / ri.saleItem.quantity) * ri.quantity;
      }
    }

    return res.json({
      from: start, to: end, type,
      summary: {
        taxableRevenue:  round2(taxableRevenue),
        outputCGST:      round2(outputCGST),
        outputSGST:      round2(outputSGST),
        outputIGST:      round2(outputIGST),
        totalOutputGST:  round2(outputCGST + outputSGST + outputIGST),
        returnGST:       round2(returnGST),
        netGSTPayable:   round2(outputCGST + outputSGST + outputIGST - returnGST),
      },
    });
  } catch (err) {
    console.error("getGSTSummary:", err);
    return res.status(500).json({ message: "GST summary failed" });
  }
};
