// ✅ NEW: backend/src/services/invoice.service.js
// Generates PDF invoice using pdfkit and saves to:
//   Windows: C:\Users\<user>\Documents\<CompanyName>\Invoice\YYYY\invoice_<no>.pdf
//   Linux/Mac: ~/Documents/<CompanyName>/Invoice/YYYY/invoice_<no>.pdf
//
// No Poppler required — pdfkit is pure Node.js, no external binaries needed.
// Usage: await generateAndSaveInvoicePDF(saleId)
// Returns: { filePath, company, sale }

import PDFDocument from "pdfkit";
import fs          from "fs";
import path        from "path";
import os          from "os";
import { PassThrough } from "stream";
import prisma from "../lib/prisma.js";

/* ── Helpers ─────────────────────────────────────────────── */
const fmt2 = (n) =>
  `Rs.${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const safeFileName = (s) => (s || "Amaira").replace(/[<>:"/\\|?*\s]+/g, "_");

/* ── Build save path ─────────────────────────────────────────
   C:\Users\<user>\Documents\<CompanyName>\Invoice\YYYY\invoice_<invoiceNo>.pdf
──────────────────────────────────────────────────────────── */
const buildSavePath = (companyName, invoiceNo, saleDate) => {
  const d     = saleDate ? new Date(saleDate) : new Date();
  const year  = d.getFullYear().toString();
  const safe  = safeFileName(companyName);
  const dir   = path.join(os.homedir(), "Documents", safe, "Invoice", year);
  fs.mkdirSync(dir, { recursive: true });
  const file  = `invoice_${safeFileName(invoiceNo)}.pdf`;
  return path.join(dir, file);
};

/* ═══════════════════════════════════════════════════════════
   CORE: Generate & save invoice PDF
═══════════════════════════════════════════════════════════ */
export const generateAndSaveInvoicePDF = async (saleId) => {
  /* ── Fetch data ── */
  const sale = await prisma.sale.findUnique({
    where:   { id: saleId },
    include: {
      items: {
        include: {
          variant: { include: { product: { include: { brand: true } } } },
        },
      },
      payments: true,
    },
  });
  if (!sale) throw new Error(`Sale not found: ${saleId}`);

  const company = await prisma.companyProfile.findFirst().catch(() => null);
  const compName = company?.name || "Amaira";

  const saleDate = sale.saleDate || sale.createdAt || new Date();
  const filePath = buildSavePath(compName, sale.invoiceNo, saleDate);

  /* ── Create PDF (A4) ── */
  const doc  = new PDFDocument({ size: "A4", margin: 40, autoFirstPage: true });
  const ws   = fs.createWriteStream(filePath);
  doc.pipe(ws);

  const intraState = !sale.state ||
    (company?.state || "Tamil Nadu").toLowerCase() === sale.state.toLowerCase();

  /* ════════════════ HEADER ════════════════ */
  // Logo (if available and file exists locally)
  let headerY = 40;
  if (company?.logoUrl && company.logoUrl.startsWith("/") && fs.existsSync(company.logoUrl)) {
    doc.image(company.logoUrl, 40, headerY, { width: 60, height: 60 });
    headerY = 40;
  }

  const textX = company?.logoUrl ? 115 : 40;

  doc.font("Helvetica-Bold").fontSize(18).fillColor("#1a2332")
     .text(compName, textX, headerY, { lineBreak: false });

  doc.font("Helvetica").fontSize(9).fillColor("#596065");
  if (company?.address) doc.text(company.address, textX, headerY + 22);
  if (company?.city)    doc.text(`${company.city}, ${company.state || ""} — ${company.pincode || ""}`, textX, headerY + 32);
  if (company?.phone)   doc.text(`Ph: ${company.phone}`, textX, headerY + 42);
  if (company?.gstNumber)
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#006a6a")
       .text(`GSTIN: ${company.gstNumber}`, textX, headerY + 52);

  // TAX INVOICE title (right aligned)
  doc.font("Helvetica-Bold").fontSize(20).fillColor("#006a6a")
     .text("TAX INVOICE", 0, headerY + 8, { align: "right" });
  doc.font("Helvetica").fontSize(8).fillColor("#596065")
     .text(sale.gstNumber ? "B2B" : "B2C", 0, headerY + 32, { align: "right" });

  /* ── Divider ── */
  doc.moveTo(40, 115).lineTo(555, 115).lineWidth(1.5).strokeColor("#006a6a").stroke();
  doc.moveDown(0.5);

  /* ════════════════ INVOICE META (two columns) ════════════════ */
  const metaY = 122;
  doc.font("Helvetica").fontSize(9).fillColor("#596065");
  // Left: Invoice info
  doc.text("Invoice No",  40,  metaY).text(":", 115, metaY).font("Helvetica-Bold").fillColor("#1a2332").text(sale.invoiceNo, 122, metaY);
  doc.font("Helvetica").fillColor("#596065");
  doc.text("Date",        40,  metaY + 14).text(":", 115, metaY + 14).font("Helvetica-Bold").fillColor("#1a2332")
     .text(new Date(saleDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }), 122, metaY + 14);
  doc.font("Helvetica").fillColor("#596065");
  doc.text("Sale Type",   40,  metaY + 28).text(":", 115, metaY + 28).font("Helvetica-Bold").fillColor("#1a2332").text(sale.saleType || "OFFLINE", 122, metaY + 28);

  // Right: Customer info
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#1a2332").text("BILL TO", 350, metaY);
  doc.font("Helvetica").fillColor("#596065");
  doc.text(sale.customerName,            350, metaY + 14);
  if (sale.mobileNumber) doc.text(`Ph: ${sale.mobileNumber}`, 350, metaY + 26);
  if (sale.city)         doc.text(`${sale.city}${sale.state ? ", " + sale.state : ""}`, 350, metaY + 38);
  if (sale.gstNumber)    doc.font("Helvetica-Bold").fillColor("#006a6a")
                            .text(`GSTIN: ${sale.gstNumber}`, 350, metaY + 50);

  /* ── Divider ── */
  const tableY = 182;
  doc.moveTo(40, tableY - 2).lineTo(555, tableY - 2).lineWidth(0.5).strokeColor("#acb3b8").stroke();

  /* ════════════════ ITEMS TABLE ════════════════ */
  // Header row
  doc.rect(40, tableY, 515, 18).fill("#f1f4f7");
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#596065");
  const colX = { no: 40, item: 56, hsn: 230, qty: 278, rate: 315, disc: 365, gst: 405, total: 455 };
  const rowHeight = 18;
  doc.text("#",        colX.no,    tableY + 5);
  doc.text("Product",  colX.item,  tableY + 5, { width: 168 });
  doc.text("HSN",      colX.hsn,   tableY + 5, { width: 42, align: "right" });
  doc.text("Qty",      colX.qty,   tableY + 5, { width: 32, align: "right" });
  doc.text("Rate",     colX.rate,  tableY + 5, { width: 44, align: "right" });
  doc.text("Disc",     colX.disc,  tableY + 5, { width: 34, align: "right" });
  doc.text("GST%",     colX.gst,   tableY + 5, { width: 44, align: "right" });
  doc.text("Amount",   colX.total, tableY + 5, { width: 55, align: "right" });

  let rowY      = tableY + 18;
  let totalCGST = 0, totalSGST = 0, totalIGST = 0;
  let rowNum    = 0;

  for (const item of sale.items) {
    rowNum++;
    const product  = item.variant?.product;
    const variant  = item.variant;
    const bgColor  = rowNum % 2 === 0 ? "#f8fafc" : "#ffffff";

    doc.rect(40, rowY, 515, rowHeight).fill(bgColor);
    doc.font("Helvetica").fontSize(8).fillColor("#1a2332");

    const cgst = intraState ? item.gstAmount / 2 : 0;
    const sgst = intraState ? item.gstAmount / 2 : 0;
    const igst = intraState ? 0 : item.gstAmount;
    totalCGST += cgst; totalSGST += sgst; totalIGST += igst;

    const itemName = `${product?.name || "Item"} (${variant?.size || ""}/${variant?.color || ""})`;

    doc.text(String(rowNum),                          colX.no,    rowY + 5);
    doc.text(itemName,                                colX.item,  rowY + 5, { width: 168, ellipsis: true });
    doc.fillColor("#596065");
    doc.text(product?.hsnCode || "—",                 colX.hsn,   rowY + 5, { width: 42,  align: "right" });
    doc.fillColor("#1a2332");
    doc.text(String(item.quantity),                   colX.qty,   rowY + 5, { width: 32,  align: "right" });
    doc.text(fmt2(item.price),                        colX.rate,  rowY + 5, { width: 44,  align: "right" });
    doc.fillColor("#16a34a");
    doc.text(item.itemDiscount > 0 ? `-${fmt2(item.itemDiscount)}` : "—", colX.disc, rowY + 5, { width: 34, align: "right" });
    doc.fillColor("#8523dd");
    doc.text(`${item.gstPercent}%`,                   colX.gst,   rowY + 5, { width: 44,  align: "right" });
    doc.fillColor("#1a2332").font("Helvetica-Bold");
    doc.text(fmt2(item.finalAmount),                  colX.total, rowY + 5, { width: 55,  align: "right" });

    rowY += rowHeight;
  }

  /* ── Table bottom border ── */
  doc.moveTo(40, rowY).lineTo(555, rowY).lineWidth(0.5).strokeColor("#acb3b8").stroke();
  rowY += 8;

  /* ════════════════ TOTALS (right column) ════════════════ */
  const totX    = 360;
  const totValX = 445;
  const totW    = 110;

  const addTotalRow = (label, value, bold = false, color = "#1a2332") => {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor("#596065")
       .text(label, totX, rowY, { width: 80 });
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fillColor(color)
       .text(value, totValX, rowY, { width: totW, align: "right" });
    rowY += 14;
  };

  addTotalRow("Subtotal (Taxable)", fmt2(sale.subTotal));
  if (intraState) {
    addTotalRow("CGST",  fmt2(totalCGST), false, "#8523dd");
    addTotalRow("SGST",  fmt2(totalSGST), false, "#8523dd");
  } else {
    addTotalRow("IGST",  fmt2(totalIGST), false, "#8523dd");
  }
  if (sale.billDiscount > 0)    addTotalRow("Bill Discount", `-${fmt2(sale.billDiscount)}`, false, "#16a34a");
  if (sale.customCharges > 0)   addTotalRow("Custom Charges", fmt2(sale.customCharges));
  if (sale.deliveryCharges > 0) addTotalRow("Delivery",        fmt2(sale.deliveryCharges));

  // Grand total box
  doc.rect(totX - 5, rowY, totW + 90, 22).fill("#006a6a");
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#ffffff");
  doc.text("GRAND TOTAL",     totX - 2,  rowY + 5, { width: 80 });
  doc.text(fmt2(sale.totalAmount), totValX, rowY + 5, { width: totW, align: "right" });
  rowY += 30;

  /* ── Payment methods ── */
  if (sale.payments?.length) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#596065").text("Payment:", 40, rowY);
    rowY += 12;
    for (const p of sale.payments) {
      doc.font("Helvetica").fontSize(8).fillColor("#1a2332")
         .text(`  ${p.method}: ${fmt2(p.amount)}`, 40, rowY);
      rowY += 12;
    }
  }

  /* ── Footer ── */
  const footerY = 750;
  doc.moveTo(40, footerY).lineTo(555, footerY).lineWidth(0.5).strokeColor("#acb3b8").stroke();
  doc.font("Helvetica").fontSize(8).fillColor("#596065")
     .text("Thank you for your business!", 40, footerY + 6, { align: "center" });
  doc.font("Helvetica-Bold").fillColor("#006a6a")
     .text(compName, 40, footerY + 18, { align: "center" });
  doc.font("Helvetica").fillColor("#acb3b8")
     .text("This is a computer generated invoice", 0, footerY + 30, { align: "right" });

  // Authorised signature
  doc.font("Helvetica").fontSize(8).fillColor("#596065")
     .text("Authorised Signature", 420, footerY + 6)
     .text("___________________", 420, footerY + 18);

  /* ── End PDF ── */
  doc.end();

  await new Promise((resolve, reject) => {
    ws.on("finish", resolve);
    ws.on("error", reject);
  });

  console.log(`✅ Invoice PDF saved: ${filePath}`);
  return { filePath, company, sale };
};

/* ═══════════════════════════════════════════════════════════
   THERMAL: 80mm receipt
═══════════════════════════════════════════════════════════ */
export const generateThermalPDF = async (saleId) => {
  const sale = await prisma.sale.findUnique({
    where:   { id: saleId },
    include: { items: { include: { variant: { include: { product: true } } } }, payments: true },
  });
  if (!sale) throw new Error(`Sale not found: ${saleId}`);

  const company = await prisma.companyProfile.findFirst().catch(() => null);
  const compName = company?.name || "Amaira";
  const saleDate = sale.saleDate || sale.createdAt || new Date();
  const filePath = buildSavePath(compName, `${sale.invoiceNo}_thermal`, saleDate);

  const doc = new PDFDocument({ size: [226, 841], margin: 6, autoFirstPage: true });
  const ws  = fs.createWriteStream(filePath);
  doc.pipe(ws);

  const intraState = !sale.state || (company?.state || "Tamil Nadu").toLowerCase() === sale.state.toLowerCase();
  let totalCGST = 0, totalSGST = 0, totalIGST = 0;

  doc.font("Helvetica-Bold").fontSize(13).fillColor("#1a2332").text(compName, { align: "center" });
  if (company?.city) doc.font("Helvetica").fontSize(7).fillColor("#596065").text(company.city, { align: "center" });
  if (company?.gstNumber) doc.font("Helvetica").fontSize(7).text(`GSTIN: ${company.gstNumber}`, { align: "center" });
  doc.font("Helvetica").fontSize(7).text("--------------------------------", { align: "center" });
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#006a6a").text("TAX INVOICE", { align: "center" });
  doc.font("Helvetica").fontSize(7).fillColor("#596065").text("--------------------------------", { align: "center" });

  doc.font("Helvetica").fontSize(7).fillColor("#1a2332");
  doc.text(`Invoice: ${sale.invoiceNo}`);
  doc.text(`Date: ${new Date(saleDate).toLocaleDateString("en-IN")}`);
  doc.text(`Customer: ${sale.customerName}`);
  if (sale.mobileNumber) doc.text(`Mobile: ${sale.mobileNumber}`);
  if (sale.gstNumber)    doc.text(`GSTIN: ${sale.gstNumber}`);
  doc.text("--------------------------------", { align: "center" });

  for (const item of sale.items) {
    const product = item.variant?.product;
    const cgst = intraState ? item.gstAmount / 2 : 0;
    const sgst = intraState ? item.gstAmount / 2 : 0;
    const igst = intraState ? 0 : item.gstAmount;
    totalCGST += cgst; totalSGST += sgst; totalIGST += igst;

    doc.font("Helvetica-Bold").fontSize(7).text(`${product?.name || "Item"}`);
    doc.font("Helvetica").fontSize(7)
       .text(`${item.variant?.size}/${item.variant?.color}  Qty:${item.quantity}  @${fmt2(item.price)}`);
    if (item.itemDiscount > 0) doc.text(`  Disc: -${fmt2(item.itemDiscount)}/pc`);
    doc.text(`  GST ${item.gstPercent}%: ${fmt2(item.gstAmount)}   Total: ${fmt2(item.finalAmount)}`);
  }

  doc.text("--------------------------------", { align: "center" });
  doc.font("Helvetica").fontSize(7).text(`Taxable: ${fmt2(sale.subTotal)}`);
  if (intraState) {
    doc.text(`CGST: ${fmt2(totalCGST)}`);
    doc.text(`SGST: ${fmt2(totalSGST)}`);
  } else {
    doc.text(`IGST: ${fmt2(totalIGST)}`);
  }
  if (sale.billDiscount > 0)    doc.text(`Discount: -${fmt2(sale.billDiscount)}`);
  if (sale.deliveryCharges > 0) doc.text(`Delivery: ${fmt2(sale.deliveryCharges)}`);

  doc.font("Helvetica-Bold").fontSize(10).fillColor("#1a2332").text(`TOTAL: ${fmt2(sale.totalAmount)}`);
  doc.font("Helvetica").fontSize(7).fillColor("#596065").text("--------------------------------", { align: "center" });
  for (const p of sale.payments || []) doc.text(`${p.method}: ${fmt2(p.amount)}`);
  doc.text("--------------------------------", { align: "center" });
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#006a6a").text("Thank you!", { align: "center" });
  doc.font("Helvetica").fontSize(6).fillColor("#acb3b8").text(sale.invoiceNo, { align: "center" });

  doc.end();
  await new Promise((resolve, reject) => { ws.on("finish", resolve); ws.on("error", reject); });

  console.log(`✅ Thermal PDF saved: ${filePath}`);
  return { filePath, sale };
};
