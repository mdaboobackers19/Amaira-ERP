import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/* ===============================
   GET FINANCIAL YEAR RANGE
================================= */
const getFinancialYearRange = () => {
  const now = new Date();
  const year =
    now.getMonth() >= 3
      ? now.getFullYear()
      : now.getFullYear() - 1;

  return {
    start: new Date(year, 3, 1),
    end: new Date(year + 1, 2, 31, 23, 59, 59),
  };
};

export const getGSTDashboard = async (req, res) => {
  try {

    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    /* ============================
       CURRENT MONTH LEDGER
    ============================ */

    const currentLedger = await prisma.gstLedger.findUnique({
      where: {
        month_year: {
          month: currentMonth,
          year: currentYear,
        },
      },
    });

    /* ============================
       ANNUAL TURNOVER
    ============================ */

    const fy = getFinancialYearRange();

    const annual = await prisma.sale.aggregate({
      _sum: { totalAmount: true },
      where: {
        saleDate: {
          gte: fy.start,
          lte: fy.end,
        },
      },
    });

    const annualTurnover = annual._sum.totalAmount || 0;

    const filingSlab =
      annualTurnover > 50000000
        ? "Monthly Filing"
        : "Quarterly Filing (QRMP Eligible)";

    /* ============================
       PENDING MONTHS
    ============================ */

    const ledgers = await prisma.gstLedger.findMany({
      orderBy: [
        { year: "desc" },
        { month: "desc" },
      ],
    });

    const pendingMonths = ledgers.filter(
      (l) => l.filingStatus !== "FILED"
    );

    const lastFiled = ledgers.find(
      (l) => l.filingStatus === "FILED"
    );

    res.json({
      currentMonth: {
        month: currentMonth,
        year: currentYear,
        outputGST: currentLedger?.outputGST || 0,
        inputGST: currentLedger?.inputGST || 0,
        payableGST: currentLedger?.payableGST || 0,
        carryForward: currentLedger?.carryForward || 0,
        filingStatus:
          currentLedger?.filingStatus || "NOT_PROCESSED",
      },

      annualTurnover,
      filingSlab,

      compliance: {
        pendingMonths: pendingMonths.map((m) => ({
          month: m.month,
          year: m.year,
          status: m.filingStatus,
        })),
        lastFiledMonth: lastFiled
          ? {
              month: lastFiled.month,
              year: lastFiled.year,
            }
          : null,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to load GST dashboard",
    });
  }
};