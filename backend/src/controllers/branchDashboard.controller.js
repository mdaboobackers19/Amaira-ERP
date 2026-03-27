import { PrismaClient } from "@prisma/client";
import { branchDashboardSchema } from "../validators/branchDashboard.validator.js";

const prisma = new PrismaClient();

export const getBranchDashboard = async (req, res) => {
  try {

    const parsed = branchDashboardSchema.safeParse(req.query);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid parameters",
        errors: parsed.error.format(),
      });
    }

    const { branchId, type, month, year, from, to } = parsed.data;

    let startDate, endDate;

    if (type === "MONTHLY") {
      startDate = new Date(year, month - 1, 1);
      endDate = new Date(year, month, 0, 23, 59, 59);
    }

    if (type === "YEARLY") {
      startDate = new Date(year, 0, 1);
      endDate = new Date(year, 11, 31, 23, 59, 59);
    }

    if (type === "CUSTOM") {
      startDate = new Date(from);
      endDate = new Date(to);
    }

    /* ===============================
       SALES DATA
    =============================== */

    const sales = await prisma.sale.findMany({
      where: {
        branchId,
        saleDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
      },
    });

    let revenue = 0;
    let cogs = 0;

    const productMap = {};

    sales.forEach(sale => {
      revenue += sale.totalAmount;

      sale.items.forEach(item => {
        cogs += item.variant.costPrice * item.quantity;

        const name = item.variant.product.name;

        if (!productMap[name]) {
          productMap[name] = 0;
        }

        productMap[name] += item.quantity;
      });
    });

    const grossProfit = revenue - cogs;

    /* ===============================
       EXPENSE DATA
    =============================== */

    const expenses = await prisma.expense.findMany({
      where: {
        branchId,
        expenseDate: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const totalExpense = expenses.reduce(
      (sum, e) => sum + e.amount,
      0
    );

    const netProfit = grossProfit - totalExpense;

    const margin =
      revenue > 0
        ? ((netProfit / revenue) * 100).toFixed(2)
        : 0;

    /* ===============================
       STOCK DATA
    =============================== */

    const stocks = await prisma.branchStock.findMany({
      where: { branchId },
      include: {
        variant: true,
      },
    });

    let stockValue = 0;
    let lowStockCount = 0;

    stocks.forEach(stock => {
      stockValue += stock.stockQty * stock.variant.costPrice;

      if (stock.stockQty <= 5)
        lowStockCount++;
    });

    /* ===============================
       TOP PRODUCT
    =============================== */

    const topProduct = Object.entries(productMap)
      .sort((a, b) => b[1] - a[1])[0] || null;

    res.json({
      branchId,
      period: { from: startDate, to: endDate },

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
        lowStockCount,
      },

      performance: {
        totalSalesCount: sales.length,
        topProduct,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Branch dashboard failed",
    });
  }
};