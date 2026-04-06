// ✅ FIXED: branchDashboard.controller.js
// Fixes:
//   1. Uses req.branchId (from attachBranch middleware) instead of requiring query param
//   2. Defaults to current month if no type/month/year provided
//   3. Returns stockCount field that frontend expects
//   4. Falls back to createdAt when saleDate filter returns 0 results

import prisma from "../lib/prisma.js";

export const getBranchDashboard = async (req, res) => {
  try {
    const branchId = req.branchId;
    if (!branchId) return res.status(400).json({ message: "Branch not selected" });

    const now   = new Date();
    const month = parseInt(req.query.month || (now.getMonth() + 1));
    const year  = parseInt(req.query.year  || now.getFullYear());
    const type  = req.query.type || "MONTHLY";

    let startDate, endDate;

    if (type === "YEARLY") {
      startDate = new Date(year, 0, 1);
      endDate   = new Date(year, 11, 31, 23, 59, 59);
    } else if (type === "CUSTOM" && req.query.from && req.query.to) {
      startDate = new Date(req.query.from);
      endDate   = new Date(req.query.to);
    } else {
      // Default: MONTHLY
      startDate = new Date(year, month - 1, 1);
      endDate   = new Date(year, month, 0, 23, 59, 59);
    }

    /* ── SALES ── */
    const sales = await prisma.sale.findMany({
      where: {
        branchId,
        OR: [
          { saleDate:  { gte: startDate, lte: endDate } },
          { createdAt: { gte: startDate, lte: endDate } },
        ],
      },
      include: {
        items: {
          include: {
            variant: { include: { product: true } },
          },
        },
      },
    });

    let revenue = 0;
    let cogs    = 0;
    const productMap = {};

    for (const sale of sales) {
      revenue += sale.totalAmount || 0;
      for (const item of sale.items) {
        cogs += (item.variant?.costPrice || 0) * item.quantity;
        const name = item.variant?.product?.name || "Unknown";
        productMap[name] = (productMap[name] || 0) + item.quantity;
      }
    }

    const grossProfit = revenue - cogs;

    /* ── EXPENSES ── */
    const expenses = await prisma.expense.findMany({
      where: {
        branchId,
        OR: [
          { expenseDate: { gte: startDate, lte: endDate } },
          { createdAt:   { gte: startDate, lte: endDate } },
        ],
      },
    });
    const totalExpense = expenses.reduce((s, e) => s + (e.amount || 0), 0);
    const netProfit    = grossProfit - totalExpense;
    const margin       = revenue > 0 ? ((netProfit / revenue) * 100).toFixed(2) : "0.00";

    /* ── STOCK ── */
    const stocks = await prisma.branchStock.findMany({
      where:   { branchId },
      include: { variant: true },
    });

    let stockValue    = 0;
    let lowStockCount = 0;
    const stockCount  = stocks.length;

    for (const s of stocks) {
      stockValue    += (s.stockQty || 0) * (s.variant?.costPrice || 0);
      if ((s.stockQty || 0) <= 5) lowStockCount++;
    }

    /* ── PENDING APPROVALS ── */
	let pendingStock = 0;
	let pendingTransfers = 0;
	
	if (prisma.stockEntry) {
	pendingStock = await prisma.stockEntry.count({
		where: { branchId, status: "PENDING" },
	});
	}
	
	if (prisma.stockTransfer) {
	pendingTransfers = await prisma.stockTransfer.count({
		where: { toBranchId: branchId, status: "PENDING" },
	});
	}

    /* ── TOP PRODUCT ── */
    const topProduct = Object.entries(productMap)
      .sort((a, b) => b[1] - a[1])[0] || null;

    return res.json({
      branchId,
      period: { from: startDate, to: endDate, type, month, year },

      // ✅ stockCount field the frontend StatCard expects
      stockCount,

      // ✅ pendingTransfers field the frontend pendingCount uses
      pendingTransfers: pendingStock + pendingTransfers,

      financials: {
        revenue,
        cogs,
        grossProfit,
        totalExpense,
        netProfit,
        profitMarginPercent: margin,
      },

      inventory: {
        stockValue,
        stockCount,
        lowStockCount,
      },

      performance: {
        totalSalesCount: sales.length,
        topProduct,
      },
    });

  } catch (error) {
    console.error("getBranchDashboard:", error);
    return res.status(500).json({ message: "Dashboard data unavailable", error: error.message });
  }
};
