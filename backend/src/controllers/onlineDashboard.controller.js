import { PrismaClient } from "@prisma/client";
import { onlineDashboardSchema } from "../validators/onlineDashboard.validator.js";

const prisma = new PrismaClient();

export const getOnlineDashboard = async (req, res) => {
  try {

    const parsed = onlineDashboardSchema.safeParse(req.query);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid input",
        errors: parsed.error.format(),
      });
    }

    const { branchId } = parsed.data;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // 1️⃣ Total Online Orders
    const totalOnline = await prisma.sale.count({
      where: {
        branchId,
        saleType: "ONLINE",
      },
    });

    // 2️⃣ Completed but Not Printed
    const pendingPrint = await prisma.sale.count({
      where: {
        branchId,
        saleType: "ONLINE",
        paymentStatus: "COMPLETED",
        isPrinted: false,
      },
    });

    // 3️⃣ Pending Payment
    const pendingPayment = await prisma.sale.count({
      where: {
        branchId,
        saleType: "ONLINE",
        paymentStatus: "PENDING",
      },
    });

    // 4️⃣ Today's Online Orders
    const todaysOnline = await prisma.sale.count({
      where: {
        branchId,
        saleType: "ONLINE",
        saleDate: {
          gte: todayStart,
        },
      },
    });

    // 5️⃣ Platform Breakdown
    const platformData = await prisma.sale.groupBy({
      by: ["platform"],
      where: {
        branchId,
        saleType: "ONLINE",
      },
      _count: true,
      _sum: {
        totalAmount: true,
      },
    });

    // 6️⃣ Total Online Revenue
    const revenueData = await prisma.sale.aggregate({
      where: {
        branchId,
        saleType: "ONLINE",
        paymentStatus: "COMPLETED",
      },
      _sum: {
        totalAmount: true,
      },
    });

    res.json({
      branchId,
      summary: {
        totalOnline,
        pendingPrint,
        pendingPayment,
        todaysOnline,
        totalOnlineRevenue:
          revenueData._sum.totalAmount || 0,
      },
      platformBreakdown: platformData,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Online dashboard failed",
    });
  }
};