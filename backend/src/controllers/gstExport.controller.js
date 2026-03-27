import { PrismaClient } from "@prisma/client";
import ExcelJS from "exceljs";

const prisma = new PrismaClient();

export const exportGSTR1 = async (req, res) => {
  try {

    const { month, year } = req.query;

    if (!month || !year) {
      return res.status(400).json({
        message: "Provide month and year",
      });
    }

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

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

    const workbook = new ExcelJS.Workbook();

    /* ===============================
       B2B SHEET
    ================================ */

    const b2bSheet = workbook.addWorksheet("B2B");

    b2bSheet.columns = [
      { header: "Invoice No", key: "invoiceNo", width: 20 },
      { header: "Invoice Date", key: "date", width: 15 },
      { header: "GSTIN", key: "gstin", width: 20 },
      { header: "Taxable Value", key: "taxable", width: 15 },
      { header: "CGST", key: "cgst", width: 15 },
      { header: "SGST", key: "sgst", width: 15 },
      { header: "IGST", key: "igst", width: 15 },
      { header: "Total Invoice Value", key: "total", width: 20 },
    ];

    /* ===============================
       B2C SHEET
    ================================ */

    const b2cSheet = workbook.addWorksheet("B2C");

    b2cSheet.columns = [
      { header: "Invoice No", key: "invoiceNo", width: 20 },
      { header: "Invoice Date", key: "date", width: 15 },
      { header: "Taxable Value", key: "taxable", width: 15 },
      { header: "CGST", key: "cgst", width: 15 },
      { header: "SGST", key: "sgst", width: 15 },
      { header: "IGST", key: "igst", width: 15 },
      { header: "Total Invoice Value", key: "total", width: 20 },
    ];

    sales.forEach((sale) => {

      let taxableValue = 0;
      let totalCGST = 0;
      let totalSGST = 0;
      let totalIGST = 0;

      const intraState = sale.state === "Tamil Nadu"; // improve later dynamic

      sale.items.forEach((item) => {

        taxableValue += item.finalAmount;

        if (intraState) {
          totalCGST += item.gstAmount / 2;
          totalSGST += item.gstAmount / 2;
        } else {
          totalIGST += item.gstAmount;
        }
      });

      const rowData = {
        invoiceNo: sale.invoiceNo,
        date: sale.saleDate.toDateString(),
        taxable: taxableValue,
        cgst: totalCGST,
        sgst: totalSGST,
        igst: totalIGST,
        total: sale.totalAmount,
      };

      if (sale.gstNumber) {
        b2bSheet.addRow({
          ...rowData,
          gstin: sale.gstNumber,
        });
      } else {
        b2cSheet.addRow(rowData);
      }
    });

    /* ===============================
       SUMMARY SHEET
    ================================ */

    const summary = workbook.addWorksheet("Summary");

    const totalTurnover = sales.reduce(
      (sum, s) => sum + s.totalAmount,
      0
    );

    summary.addRow(["Total Invoices", sales.length]);
    summary.addRow(["Total Turnover", totalTurnover]);

    /* ===============================
       SEND FILE
    ================================ */

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=GSTR1-${month}-${year}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "GSTR-1 export failed",
    });
  }
};