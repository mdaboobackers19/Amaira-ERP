import PDFDocument from "pdfkit";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/* ===============================
   Number to Words (Improved)
================================= */
const numberToWords = (num) => {
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  });
  return formatter.format(num);
};

/* ===============================
   MAIN INVOICE ENGINE
================================= */
export const generateInvoice = async (req, res) => {
  try {
    const { saleId } = req.params;
    const { format = "A4" } = req.query;

    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
        payments: true,
      },
    });

    const company = await prisma.companyProfile.findFirst();

    if (!sale || !company)
      return res.status(404).json({ message: "Data not found" });

    const doc = new PDFDocument({
      size: format === "THERMAL" ? [226, 1000] : "A4",
      margin: 40,
    });

    res.setHeader(
      "Content-Disposition",
      `inline; filename=invoice-${sale.invoiceNo}.pdf`
    );
    res.setHeader("Content-Type", "application/pdf");

    doc.pipe(res);

    const isThermal = format === "THERMAL";

    /* ==================================
       HEADER SECTION
    ================================== */

    if (!isThermal) {
      doc.fontSize(20).text(company.name, { align: "center" });
      doc.fontSize(10).text("Elegance in Every Thread", {
        align: "center",
      });

      doc.moveDown(0.5);

      doc.fontSize(10).text(company.address, { align: "center" });
      doc.text(`${company.city}, ${company.state} - ${company.pincode}`, {
        align: "center",
      });

      if (company.gstNumber)
        doc.text(`GSTIN: ${company.gstNumber}`, {
          align: "center",
        });

      doc.moveDown();
    } else {
      doc.fontSize(14).text(company.name, { align: "center" });
      doc.fontSize(8).text(company.city, { align: "center" });
      doc.moveDown();
    }

    /* ==================================
       INVOICE INFO
    ================================== */

    doc.fontSize(10);
    doc.text(`Invoice No: ${sale.invoiceNo}`);
    doc.text(`Date: ${sale.saleDate.toDateString()}`);

    if (sale.customerName)
      doc.text(`Customer: ${sale.customerName}`);

    if (sale.mobileNumber)
      doc.text(`Mobile: ${sale.mobileNumber}`);

    if (sale.gstNumber)
      doc.text(`Customer GSTIN: ${sale.gstNumber}`);

    doc.moveDown();

    /* ==================================
       TABLE HEADER
    ================================== */

    if (!isThermal) {
      doc.fontSize(11);
      doc.text("Item", 50, doc.y);
      doc.text("HSN", 220, doc.y);
      doc.text("Qty", 270, doc.y);
      doc.text("Rate", 320, doc.y);
      doc.text("GST%", 380, doc.y);
      doc.text("GST Amt", 430, doc.y);
      doc.text("Total", 500, doc.y);
      doc.moveDown();
      doc.moveTo(40, doc.y).lineTo(550, doc.y).stroke();
    } else {
      doc.text("----------------------------------");
    }

    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;

    const intraState = sale.state === company.state;

    /* ==================================
       ITEMS
    ================================== */

    sale.items.forEach((item) => {
      const product = item.variant.product;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (intraState) {
        cgst = item.gstAmount / 2;
        sgst = item.gstAmount / 2;
        totalCGST += cgst;
        totalSGST += sgst;
      } else {
        igst = item.gstAmount;
        totalIGST += igst;
      }

      if (!isThermal) {
        doc.text(product.name, 50, doc.y);
        doc.text(product.hsnCode || "-", 220, doc.y);
        doc.text(item.quantity, 270, doc.y);
        doc.text(item.price.toFixed(2), 320, doc.y);
        doc.text(item.gstPercent + "%", 380, doc.y);
        doc.text(item.gstAmount.toFixed(2), 430, doc.y);
        doc.text(item.finalAmount.toFixed(2), 500, doc.y);
        doc.moveDown();
      } else {
        doc.text(`${product.name}`);
        doc.text(
          `Qty:${item.quantity}  Rate:${item.price}  Total:${item.finalAmount}`
        );
        doc.moveDown(0.5);
      }
    });

    doc.moveDown();

    /* ==================================
       TOTAL SECTION
    ================================== */

    doc.text(`SubTotal: ₹${sale.subTotal.toFixed(2)}`);
    doc.text(`Bill Discount: ₹${sale.billDiscount.toFixed(2)}`);
    doc.text(`Custom Charges: ₹${sale.customCharges.toFixed(2)}`);
    doc.text(`Delivery Charges: ₹${sale.deliveryCharges.toFixed(2)}`);

    if (intraState) {
      doc.text(`CGST: ₹${totalCGST.toFixed(2)}`);
      doc.text(`SGST: ₹${totalSGST.toFixed(2)}`);
    } else {
      doc.text(`IGST: ₹${totalIGST.toFixed(2)}`);
    }

    doc.moveDown();
    doc.fontSize(12).text(
      `Grand Total: ₹${sale.totalAmount.toFixed(2)}`
    );

    doc.moveDown();
    doc.fontSize(9).text(
      `Amount in Words: ${numberToWords(sale.totalAmount)}`
    );

    /* ==================================
       PAYMENT SECTION
    ================================== */

    doc.moveDown();
    doc.text("Payment Details:");

    sale.payments.forEach((p) => {
      doc.text(`${p.method}: ₹${p.amount.toFixed(2)}`);
    });

    if (!isThermal) {
      doc.moveDown(3);
      doc.text("Authorized Signature", { align: "right" });
    }

    doc.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Invoice generation failed" });
  }
};