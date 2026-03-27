import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/*
=========================================
GST Filing Eligibility
=========================================
*/
export const getGSTFilingEligibility = async (req, res) => {
  try {
    const startOfYear = new Date(new Date().getFullYear(), 0, 1);

    const sales = await prisma.sale.aggregate({
      _sum: { totalAmount: true },
      where: {
        saleDate: { gte: startOfYear },
      },
    });

    const turnover = sales._sum.totalAmount || 0;

    const filingType =
      turnover > 50000000
        ? "Monthly Filing Required"
        : "Quarterly Filing Eligible (QRMP)";

    res.json({
      financialYearTurnover: turnover,
      filingType,
    });

  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

/*
=========================================
GST Summary Report
=========================================
*/
export const getGSTSummary = async (req, res) => {
  try {
    const { from, to } = req.query;

    const startDate = new Date(from);
    const endDate = new Date(to);

    const items = await prisma.saleItem.findMany({
      where: {
        sale: {
          saleDate: {
            gte: startDate,
            lte: endDate,
          },
        },
      },
    });

    let totalTaxable = 0;
    let totalGST = 0;

    items.forEach(item => {
      totalTaxable += item.price * item.quantity;
      totalGST += item.gstAmount;
    });

    res.json({
      from,
      to,
      totalTaxable,
      totalGST,
    });

  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

export const getSalesReport = async (req, res) => {
  try {
    const { type, from, to } = req.query;

    let startDate, endDate;

    const now = new Date();

    switch (type) {
      case "daily":
        startDate = new Date(now.setHours(0, 0, 0, 0));
        endDate = new Date();
        break;

      case "weekly":
        const firstDayOfWeek = new Date();
        firstDayOfWeek.setDate(now.getDate() - now.getDay());
        firstDayOfWeek.setHours(0, 0, 0, 0);
        startDate = firstDayOfWeek;
        endDate = new Date();
        break;

      case "monthly":
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date();
        break;

      case "quarterly":
        const quarter = Math.floor(now.getMonth() / 3);
        startDate = new Date(now.getFullYear(), quarter * 3, 1);
        endDate = new Date();
        break;

      case "yearly":
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date();
        break;

      case "custom":
        if (!from || !to) {
          return res.status(400).json({
            message: "Provide from and to dates",
          });
        }
        startDate = new Date(from);
        endDate = new Date(to);
        break;

      default:
        return res.status(400).json({
          message: "Invalid report type",
        });
    }

    const sales = await prisma.sale.findMany({
      where: {
        saleDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        items: true,
      },
    });

    const totalRevenue = sales.reduce(
      (sum, sale) => sum + sale.totalAmount,
      0
    );

    const totalInvoices = sales.length;

    const totalItemsSold = sales.reduce(
      (sum, sale) =>
        sum +
        sale.items.reduce(
          (itemSum, item) => itemSum + item.quantity,
          0
        ),
      0
    );

    res.json({
      type,
      from: startDate,
      to: endDate,
      totalRevenue,
      totalInvoices,
      totalItemsSold,
      sales,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
export const getProfitReport = async (req, res) => {
  try {
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({
        message: "Provide from and to dates",
      });
    }

    const startDate = new Date(from);
    const endDate = new Date(to);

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
    let totalCost = 0;
    let totalProfit = 0;

    for (const sale of sales) {
      for (const item of sale.items) {
        const revenue = item.finalAmount;
        const cost = item.variant.costPrice * item.quantity;
        const profit = revenue - cost;

        totalRevenue += revenue;
        totalCost += cost;
        totalProfit += profit;
      }
    }

    res.json({
      from,
      to,
      totalRevenue,
      totalCost,
      totalProfit,
      profitMargin:
        totalRevenue > 0
          ? ((totalProfit / totalRevenue) * 100).toFixed(2)
          : 0,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
export const getSalesAnalytics = async (req, res) => {
  try {
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({
        message: "Provide from and to dates",
      });
    }

    const startDate = new Date(from);
    const endDate = new Date(to);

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
            variant: {
              include: {
                product: {
                  include: {
                    category: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const productMap = {};
    const categoryMap = {};

    for (const sale of sales) {
      for (const item of sale.items) {

        const productName = item.variant.product.name;
        const categoryName = item.variant.product.category.name;

        const revenue = item.finalAmount;
        const cost = item.variant.costPrice * item.quantity;
        const profit = revenue - cost;

        // PRODUCT LEVEL
        if (!productMap[productName]) {
          productMap[productName] = {
            quantity: 0,
            revenue: 0,
            profit: 0,
          };
        }

        productMap[productName].quantity += item.quantity;
        productMap[productName].revenue += revenue;
        productMap[productName].profit += profit;

        // CATEGORY LEVEL
        if (!categoryMap[categoryName]) {
          categoryMap[categoryName] = {
            quantity: 0,
            revenue: 0,
            profit: 0,
          };
        }

        categoryMap[categoryName].quantity += item.quantity;
        categoryMap[categoryName].revenue += revenue;
        categoryMap[categoryName].profit += profit;
      }
    }

    // Convert to array
    const productReport = Object.entries(productMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.quantity - a.quantity);

    const categoryReport = Object.entries(categoryMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.quantity - a.quantity);

    // Slow moving (sold <= 2 items)
    const slowMoving = productReport.filter(p => p.quantity <= 2);

    res.json({
      from,
      to,
      productReport,
      categoryReport,
      topSellingProducts: productReport.slice(0, 5),
      slowMovingProducts: slowMoving,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
export const getDeadStockReport = async (req, res) => {
  try {
    const { days = 30 } = req.query;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(days));

    // Variants sold recently
    const recentSales = await prisma.saleItem.findMany({
      where: {
        sale: {
          saleDate: {
            gte: cutoffDate,
          },
        },
      },
      select: { variantId: true },
    });

    const soldVariantIds = recentSales.map(s => s.variantId);

    // Variants with stock but not sold recently 
	// Update Dead Stock Report Branch wise
    const deadStock = prisma.branchStock.findMany({
		  where: {
		  	branchId,
		  	stockQty: { gt: 0 },
		  },
		  include: {
		  	variant: {
		  	include: {
		  		product: true,
		  	},
		  	},
		  },
		  });

    res.json({
      days,
      deadStock,
    });

  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};