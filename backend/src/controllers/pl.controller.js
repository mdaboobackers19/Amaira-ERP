import { PrismaClient } from "@prisma/client";
import { plQuerySchema } from "../validators/pl.validator.js";

const prisma = new PrismaClient();

export const getProfitLossReport = async (req, res) => {
  try {

    const parsed = plQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid query parameters",
        errors: parsed.error.format(),
      });
    }

    const { type, month, year, from, to } = parsed.data;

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

    /* ============================
       SALES DATA
    ============================ */

    const sales = await prisma.sale.findMany({
      where: {
        saleDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        items: {
          include: {
            variant: true,
          },
        },
      },
    });

    let totalRevenue = 0;
    let totalCOGS = 0;
    let totalOutputGST = 0;

    sales.forEach((sale) => {
      totalRevenue += sale.totalAmount;

      sale.items.forEach((item) => {
        totalCOGS += item.variant.costPrice * item.quantity;
        totalOutputGST += item.gstAmount;
      });
    });

    /* ============================
       PURCHASE DATA
    ============================ */

    const purchases = await prisma.purchase.findMany({
      where: {
        purchaseDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: { items: true },
    });

    let totalInputGST = 0;

    purchases.forEach((purchase) => {
      purchase.items.forEach((item) => {
        totalInputGST += item.gstAmount;
      });
    });
	 /* ============================
       EXPENSE DATA
    ============================ */

    const expenses = await prisma.expense.findMany({
      where: {
        expenseDate: {
          gte: startDate,
          lte: endDate,
        },
      },
    });

    const totalExpenses = expenses.reduce(
      (sum, e) => sum + e.amount,
      0
    );

    /* ============================
       PROFIT CALCULATIONS
    ============================ */

    const grossProfit = totalRevenue - totalCOGS;
    const netGSTImpact = totalOutputGST - totalInputGST;
    const netProfitBeforeExpense = grossProfit - netGSTImpact;
    const trueNetProfit = netProfitBeforeExpense - totalExpenses;

    const margin =
      totalRevenue > 0
        ? ((trueNetProfit / totalRevenue) * 100).toFixed(2)
        : 0;

    res.json({
      period: {
        from: startDate,
        to: endDate,
      },
      revenue: totalRevenue,
      costOfGoods: totalCOGS,
      grossProfit,
      outputGST: totalOutputGST,
      inputGST: totalInputGST,
      expenses: totalExpenses,
      netProfit: trueNetProfit,
      profitMarginPercent: margin,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "P&L report generation failed",
    });
  }
};