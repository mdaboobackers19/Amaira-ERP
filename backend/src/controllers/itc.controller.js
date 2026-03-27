import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const generateITCReport = async (req, res) => {
  try {

    const { month, year } = req.query;

    if (!month || !year) {
      return res.status(400).json({
        message: "Provide month and year",
      });
    }

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    /* ============================
       OUTPUT GST (SALES)
    ============================ */

    const sales = await prisma.sale.findMany({
      where: {
        saleDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: { items: true },
    });

    let outputGST = 0;

    sales.forEach((sale) => {
      sale.items.forEach((item) => {
        outputGST += item.gstAmount;
      });
    });

    /* ============================
       INPUT GST (PURCHASE)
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

    let inputGST = 0;

    purchases.forEach((purchase) => {
      purchase.items.forEach((item) => {
        inputGST += item.gstAmount;
      });
    });

    const netGSTPayable = outputGST - inputGST;

    res.json({
      period: {
        month,
        year,
      },
      outputGST,
      inputGST,
      netGSTPayable,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "ITC report generation failed",
    });
  }
};