import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const markGSTPaid = async (req, res) => {
  try {

    const { month, year, challanNo } = req.body;

    const ledger = await prisma.gstLedger.findUnique({
      where: { month_year: { month, year } },
    });

    if (!ledger)
      return res.status(404).json({
        message: "Ledger not found",
      });

    if (ledger.filingStatus !== "PENDING")
      return res.status(400).json({
        message: "Already processed",
      });

    const updated = await prisma.gstLedger.update({
      where: { month_year: { month, year } },
      data: {
        filingStatus: "PAID",
        challanNo,
        paymentDate: new Date(),
      },
    });

    res.json({
      message: "GST marked as PAID",
      updated,
    });

  } catch (error) {
    res.status(500).json({
      message: "Failed to mark GST paid",
    });
  }
};
export const markGSTFiled = async (req, res) => {
  try {

    const { month, year } = req.body;

    const ledger = await prisma.gstLedger.findUnique({
      where: { month_year: { month, year } },
    });

    if (!ledger)
      return res.status(404).json({
        message: "Ledger not found",
      });

    if (ledger.filingStatus !== "PAID")
      return res.status(400).json({
        message: "Must be PAID before filing",
      });

    const updated = await prisma.gstLedger.update({
      where: { month_year: { month, year } },
      data: {
        filingStatus: "FILED",
        filedDate: new Date(),
      },
    });

    res.json({
      message: "GST marked as FILED",
      updated,
    });

  } catch (error) {
    res.status(500).json({
      message: "Failed to mark GST filed",
    });
  }
};