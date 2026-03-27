
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const POS_ENABLED = false; // toggle when POS available


/*
=========================================
CREATE SALE (ATOMIC)
=========================================
*/
export const createSale = async (req, res) => {
  try {
    const {
      items,
      payments,
      saleType,
      customerName,
      mobileNumber,
      addressLine1,
      addressLine2,
      area,
      city,
      pincode,
      state,
      country,
      gstNumber,
      billDiscount = 0,
      customCharges = 0,
      deliveryCharges = 0,
    } = req.body;

    // ===========================
    // BASIC VALIDATIONS
    // ===========================

    if (!items?.length)
      return res.status(400).json({ message: "No items in sale" });

    if (!payments?.length)
      return res.status(400).json({ message: "Payment required" });

    if (!["OFFLINE", "ONLINE"].includes(saleType))
      return res.status(400).json({ message: "Invalid sale type" });

    if (payments.some((p) => p.amount <= 0))
      return res.status(400).json({ message: "Invalid payment amount" });

    // ===========================
    // START TRANSACTION
    // ===========================

    const result = await prisma.$transaction(async (tx) => {

      // ---------------------------
      // SAFE INVOICE GENERATION
      // ---------------------------
      const year = new Date().getFullYear().toString().slice(-2);

      const seq = await tx.invoiceSequence.upsert({
        where: { id: "INV" },
        update: { value: { increment: 1 }, year },
        create: { id: "INV", year, value: 1 },
      });

      const invoiceNo = `INV-${year}${String(seq.value).padStart(5, "0")}`;

      let subTotal = 0;
      let totalGST = 0;
      const now = new Date();
      const saleItemsData = [];

      const company = await tx.companyProfile.findFirst();
      const companyState = company?.state || "Tamil Nadu";
      const saleState = state || companyState;

      for (const item of items) {

        const variant = await tx.productVariant.findUnique({
          where: { id: item.variantId },
          include: { product: true },
        });

        if (!variant)
          throw new Error("Variant not found");

        if (variant.stockQty < item.quantity)
          throw new Error(`Insufficient stock for ${variant.barcode}`);

        // ---------------------------
        // OFFER LOGIC
        // ---------------------------
        const activeOffer = await tx.offer.findFirst({
          where: {
            isActive: true,
            startDate: { lte: now },
            endDate: { gte: now },
            OR: [
              { productId: variant.productId },
              { categoryId: variant.product.categoryId },
            ],
          },
        });

        let itemDiscount = item.itemDiscount || 0;

        if (activeOffer) {
          if (activeOffer.discountType === "PERCENTAGE") {
            itemDiscount +=
              (variant.sellingPrice * activeOffer.value) / 100;
          } else {
            itemDiscount += activeOffer.value;
          }
        }

        // ---------------------------
        // GST LOGIC
        // ---------------------------
        let gstPercent =
          variant.product.gstPercent ??
          (variant.sellingPrice > 1000 ? 12 : 5);

        const unitTaxable = variant.sellingPrice - itemDiscount;
        const lineTaxable = unitTaxable * item.quantity;
        const gstAmount = (lineTaxable * gstPercent) / 100;

        let cgst = 0;
        let sgst = 0;
        let igst = 0;

        if (saleState === companyState) {
          cgst = gstAmount / 2;
          sgst = gstAmount / 2;
        } else {
          igst = gstAmount;
        }

        subTotal += lineTaxable;
        totalGST += gstAmount;

        saleItemsData.push({
          variantId: item.variantId,
          quantity: item.quantity,
          price: variant.sellingPrice,
          gstPercent,
          gstAmount,
          itemDiscount,
          finalAmount: lineTaxable,
          offerId: activeOffer?.id || null,
        });
      }

      const totalAmount =
        subTotal +
        totalGST -
        billDiscount +
        customCharges +
        deliveryCharges;

      const paidAmount = payments.reduce(
        (sum, p) => sum + p.amount,
        0
      );

      if (Math.abs(paidAmount - totalAmount) > 0.01)
        throw new Error("Payment total mismatch");

      // ---------------------------
      // CREATE SALE
      // ---------------------------
      const sale = await tx.sale.create({
        data: {
          invoiceNo,
          saleType,
          customerName,
          mobileNumber,
          addressLine1,
          addressLine2,
          area,
          city,
          pincode,
          state,
          country,
          gstNumber,
          subTotal,
          billDiscount,
          customCharges,
          deliveryCharges,
          totalAmount,
          items: { create: saleItemsData },
          payments: { create: payments },
        },
        include: {
          items: true,
          payments: true,
        },
      });

      // ---------------------------
      // STOCK UPDATE
      // ---------------------------
      for (const item of saleItemsData) {
        await tx.productVariant.update({
          where: { id: item.variantId },
          data: {
            stockQty: { decrement: item.quantity },
          },
        });
      }

      return sale;
    });

    // ===========================
    // POS LOGIC (OUTSIDE TX)
    // ===========================

    if (POS_ENABLED) {
      const cardPayment = result.payments.find(
        (p) => p.method === "CARD"
      );

      if (cardPayment) {
        // Call POS API here
      }
    }

    // ===========================
    // RESPONSE
    // ===========================

    res.status(201).json({
      message: "Sale completed",
      sale: result,
      printUrl:
        result.saleType === "OFFLINE"
          ? `/api/invoice/a4/${result.id}`
          : `/api/invoice/thermal/${result.id}`,
    });

  } catch (error) {
    res.status(400).json({
      message: error.message || "Sale failed",
    });
  }
};
import PDFDocument from "pdfkit";
import fs from "fs";

export const generateInvoicePDF = async (req, res) => {
  try {
    const { saleId } = req.params;
    const { type = "A4" } = req.query;

    const sale = await prisma.sale.findUnique({
      where: { id: saleId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: {
                  include: { brand: true },
                },
              },
            },
          },
        },
      },
    });

    if (!sale) {
      return res.status(404).json({ message: "Sale not found" });
    }

    const doc = new PDFDocument({
      size: type === "THERMAL" ? [226, 800] : "A4",
      margin: 30,
    });

    res.setHeader(
      "Content-Disposition",
      `attachment; filename=invoice-${sale.invoiceNo}.pdf`
    );
    res.setHeader("Content-Type", "application/pdf");

    doc.pipe(res);

    // ===========================
    // HEADER
    // ===========================

    doc.fontSize(18).text("AMAIRA", { align: "center" });
    doc.fontSize(10).text("Elegance in Every Thread", {
      align: "center",
    });

    doc.moveDown();

    doc.fontSize(12).text(`Invoice: ${sale.invoiceNo}`);
    doc.text(`Date: ${sale.saleDate.toDateString()}`);
    doc.text(`Customer: ${sale.customerName}`);
    doc.text(`Mobile: ${sale.mobileNumber}`);

    doc.moveDown();

    // ===========================
    // TABLE HEADER
    // ===========================

    doc.fontSize(11).text("Items:");
    doc.moveDown(0.5);

    sale.items.forEach((item, index) => {
      doc.text(
        `${index + 1}. ${item.variant.product.name} - ${item.variant.size} - ${item.variant.color}`
      );
      doc.text(
        `Qty: ${item.quantity}  Price: ${item.price}  Disc: ${item.itemDiscount}`
      );
      doc.text(`Total: ${item.finalAmount}`);
      doc.moveDown();
    });

    doc.moveDown();

    // ===========================
    // TOTALS
    // ===========================

    doc.text(`Sub Total: ₹${sale.subTotal}`);
    doc.text(`Bill Discount: ₹${sale.billDiscount}`);
    doc.text(`Custom Charges: ₹${sale.customCharges}`);
    doc.text(`Delivery Charges: ₹${sale.deliveryCharges}`);
    doc.text(`Total Amount: ₹${sale.totalAmount}`);

    doc.moveDown();

    doc.text("Thank you for shopping with Amaira!", {
      align: "center",
    });

    doc.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Invoice generation failed" });
  }
};