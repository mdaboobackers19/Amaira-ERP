import { PrismaClient } from "@prisma/client";
import { sendEmail } from "../utils/email.js"; // your email util

const prisma = new PrismaClient();

/* ======================================
   GET FINANCIAL YEAR RANGE (APR-MAR)
====================================== */
const getFinancialYearRange = () => {
  const now = new Date();
  const year = now.getMonth() >= 3
    ? now.getFullYear()
    : now.getFullYear() - 1;

  const start = new Date(year, 3, 1); // April 1
  const end = new Date(year + 1, 2, 31, 23, 59, 59);

  return { start, end };
};

/* ======================================
   GST RETURN SUMMARY
====================================== */
export const generateGSTReport = async (req, res) => {
  try {

    const { month, year } = req.query;

    let startDate, endDate;

    if (month && year) {
      startDate = new Date(year, month - 1, 1);
      endDate = new Date(year, month, 0, 23, 59, 59);
    } else {
      const fy = getFinancialYearRange();
      startDate = fy.start;
      endDate = fy.end;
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

    let totalRevenue = 0;
    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;

    let b2bRevenue = 0;
    let b2cRevenue = 0;

    sales.forEach((sale) => {

      totalRevenue += sale.totalAmount;

      const isB2B = !!sale.gstNumber;

      sale.items.forEach((item) => {

        const gst = item.gstAmount;

        const intraState = sale.state === "Tamil Nadu"; // improve later dynamic

        if (intraState) {
          totalCGST += gst / 2;
          totalSGST += gst / 2;
        } else {
          totalIGST += gst;
        }

        if (isB2B)
          b2bRevenue += item.finalAmount;
        else
          b2cRevenue += item.finalAmount;
      });
    });

    /* ======================================
       ANNUAL TURNOVER CHECK
    ======================================= */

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

    const filingType =
      annualTurnover > 50000000
        ? "Monthly Filing Required"
        : "Quarterly Filing Eligible (QRMP)";

    /* ======================================
       AUTO EMAIL OWNER
    ======================================= */

    const owner = await prisma.user.findFirst({
      where: { role: "OWNER" },
    });

    if (owner?.email) {
      await sendEmail(
        owner.email,
        "GST Filing Summary - Amaira ERP",
        `
        <h2>GST Filing Summary</h2>
        <p>Period: ${startDate.toDateString()} - ${endDate.toDateString()}</p>
        <p>Total Revenue: ₹${totalRevenue.toFixed(2)}</p>
        <p>Annual Turnover: ₹${annualTurnover.toFixed(2)}</p>
        <p>Filing Type: <strong>${filingType}</strong></p>
        `
      );
    }

    res.json({
      period: {
        from: startDate,
        to: endDate,
      },
      totalRevenue,
      b2bRevenue,
      b2cRevenue,
      taxSummary: {
        CGST: totalCGST,
        SGST: totalSGST,
        IGST: totalIGST,
      },
      annualTurnover,
      filingType,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "GST report generation failed" });
  }
};