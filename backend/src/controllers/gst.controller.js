import prisma from "../lib/prisma.js";
// ✅ FIXED: gst.controller.js
// Uses shared gst.service.js — same engine as sale/return
// Non-blocking email, full transaction list, GSTR-1 export

import { sendEmail } from "../utils/email.js";
import { calcMonthlyGSTLedger, generateGSTR1 } from "../services/gst.service.js";

const getFinancialYearRange = () => {
  const now  = new Date();
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { start: new Date(year, 3, 1), end: new Date(year + 1, 2, 31, 23, 59, 59) };
};

/* ─── MONTHLY GST REPORT ─── */
export const generateGSTReport = async (req, res) => {
  try {
    const { month, year } = req.query;

    const m = month ? parseInt(month) : new Date().getMonth() + 1;
    const y = year  ? parseInt(year)  : new Date().getFullYear();

    // ✅ Use shared GST engine — same calculation as sale/return
	const ledger = await Promise.race([
	calcMonthlyGSTLedger(m, y),
	new Promise((_, reject) =>
		setTimeout(() => reject(new Error("GST calc timeout")), 10000)
	)
	]);

    // Transaction details for the UI table
    const startDate = new Date(y, m - 1, 1);
    const endDate   = new Date(y, m,     0, 23, 59, 59);

    const sales = await prisma.sale.findMany({
      where: {
        OR: [
          { saleDate:  { gte: startDate, lte: endDate } },
          { createdAt: { gte: startDate, lte: endDate } },
        ],
      },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });

    const transactions = sales.map(sale => {
      const taxable    = sale.items.reduce((s, i) => s + (i.finalAmount - i.gstAmount), 0);
      const gst        = sale.items.reduce((s, i) => s + i.gstAmount, 0);
      const intraState = (sale.state || "Tamil Nadu").toLowerCase() === "tamil nadu";
      return {
        invoiceNo:    sale.invoiceNo,
        customerName: sale.customerName,
        gstNumber:    sale.gstNumber || null,
        saleDate:     sale.saleDate,
        saleType:     sale.gstNumber ? "B2B" : "B2C",
        taxableAmount:Math.round((taxable + Number.EPSILON) * 100) / 100,
        cgst:         intraState ? Math.round((gst / 2 + Number.EPSILON) * 100) / 100 : 0,
        sgst:         intraState ? Math.round((gst / 2 + Number.EPSILON) * 100) / 100 : 0,
        igst:         intraState ? 0 : Math.round((gst + Number.EPSILON) * 100) / 100,
        totalAmount:  sale.totalAmount,
      };
    });

    // Annual turnover
    const fy       = getFinancialYearRange();
    const annual   = await prisma.sale.aggregate({
      _sum:  { totalAmount: true },
      where: {
        OR: [
          { saleDate:  { gte: fy.start, lte: fy.end } },
          { createdAt: { gte: fy.start, lte: fy.end } },
        ],
      },
    });
    const annualTurnover = annual._sum.totalAmount || 0;
    const filingType     = annualTurnover > 50000000
      ? "Monthly Filing (GSTR-1 + GSTR-3B)"
      : "Quarterly Filing Eligible (QRMP)";

    // Non-blocking email
    try {
      const owner = await prisma.user.findFirst({ where: { role: "OWNER" } });
      if (owner?.email) {
        await sendEmail(
          owner.email,
          `GST Summary — ${new Date(y, m - 1).toLocaleString("en-IN", { month: "long", year: "numeric" })}`,
          `<h2>GST Summary</h2>
           <p>Output GST: ₹${ledger.netOutputGST}</p>
           <p>Input GST: ₹${ledger.inputGST}</p>
           <p>GST Payable: ₹${ledger.payableGST}</p>
           <p>Carry Forward: ₹${ledger.carryForward}</p>
           <p>Filing Type: ${filingType}</p>`
        );
      }
    } catch (emailErr) {
      console.warn("GST email skipped:", emailErr.message);
    }

    return res.json({
      ...ledger,
      transactions,
      totalCGST:   ledger.outputCGST,
      totalSGST:   ledger.outputSGST,
      totalIGST:   ledger.outputIGST,
      annualTurnover,
      filingType,
      eligibleForFiling: true,
      message:     filingType,
    });
  } catch (error) {
    console.error("generateGSTReport error:", error);
    return res.status(500).json({ message: "GST report generation failed" });
  }
};

/* ─── GSTR-1 EXPORT ─── */
export const exportGSTR1 = async (req, res) => {
  try {
    const { month, year } = req.query;
    const m = month ? parseInt(month) : new Date().getMonth() + 1;
    const y = year  ? parseInt(year)  : new Date().getFullYear();

    const company = await prisma.companyProfile.findFirst();
    if (!company?.gstNumber) {
      return res.status(400).json({ message: "Company GSTIN not configured in Company Profile" });
    }

    const gstr1 = await generateGSTR1(m, y, company.gstNumber);

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename=GSTR1_${String(m).padStart(2,"0")}_${y}.json`);
    return res.json(gstr1);
  } catch (error) {
    return res.status(500).json({ message: "GSTR-1 generation failed" });
  }
};
