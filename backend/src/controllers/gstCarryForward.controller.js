import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const processGSTMonth = async (req, res) => {
  try {

    const { month, year } = req.body;

    if (!month || !year) {
      return res.status(400).json({
        message: "Provide month and year",
      });
    }

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    /* ============================
       OUTPUT GST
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
       INPUT GST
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

    /* ============================
       PREVIOUS CARRY FORWARD
    ============================ */

    const previousMonth =
      month === 1
        ? { month: 12, year: year - 1 }
        : { month: month - 1, year };

    const previousLedger = await prisma.gstLedger.findUnique({
      where: {
        month_year: previousMonth,
      },
    });

    const previousCarry = previousLedger?.carryForward || 0;

    /* ============================
       NET CALCULATION
    ============================ */

    const netGST = outputGST - inputGST - previousCarry;

    let carryForward = 0;
    let payableGST = 0;

    if (netGST > 0) {
      payableGST = netGST;
    } else {
      carryForward = Math.abs(netGST);
    }

    /* ============================
       SAVE LEDGER
    ============================ */

    const ledger = await prisma.gstLedger.upsert({
      where: {
        month_year: { month, year },
      },
      update: {
        outputGST,
        inputGST,
        netGST,
        carryForward,
      },
      create: {
		month,
		year,
		outputGST,
		inputGST,
		netGST,
		carryForward,
		payableGST,
		},
    });

    res.json({
      month,
      year,
      outputGST,
      inputGST,
      previousCarry,
      payableGST,
      carryForward,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "GST carry-forward processing failed",
    });
  }
};