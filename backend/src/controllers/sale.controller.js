// ✅ FIXED: sale.controller.js
// Key fix: Now uses shared gst.service.js for all calculations
// This ensures Sale screen = Invoice = Return (zero mismatch)

import { getIO } from "../socket/socket.js";
import { PrismaClient } from "@prisma/client";
import { logAudit } from "../services/audit.service.js";
import { saleSchema } from "../validators/sale.validator.js";
import {
  getGSTRate,
  calcBill,
  round2,
} from "../services/gst.service.js";

const prisma = new PrismaClient();

/* ─── Helper: create DB notification ─── */
const notify = async (title, message, type = "INFO", branchId = null) => {
  try {
    await prisma.notification.create({
      data: { title, message, type, branchId, status: "PENDING" },
    });
  } catch {}
};

/* ─── GET SALES ─── */
export const getSales = async (req, res) => {
  try {
    const branchId = req.branchId;
    const sales = await prisma.sale.findMany({
      where: { branchId },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: { include: { brand: true, category: true } },
              },
            },
          },
        },
        payments: true,
        returns:  true,
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(sales);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Failed to fetch sales" });
  }
};

/* ─── CREATE SALE ─── */
export const createSale = async (req, res) => {
  try {
    const parsed   = saleSchema.safeParse(req.body);
    const branchId = req.branchId;

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors:  parsed.error.format(),
      });
    }

    const {
      items, payments, saleType,
      customerName, mobileNumber,
      addressLine1, addressLine2, area, city, pincode, state, country,
      gstNumber,
      billDiscount    = 0,
      customCharges   = 0,
      deliveryCharges = 0,
    } = parsed.data;

    const intraState = (state || "Tamil Nadu").toLowerCase() === "tamil nadu";

    /* ── VALIDATE ITEMS + FETCH GST RATES ── */
    const billItems = [];
    for (const item of items) {
      const variant = await prisma.productVariant.findUnique({
        where:   { id: item.variantId },
        include: { product: true },
      });
      if (!variant) throw new Error(`Variant not found: ${item.variantId}`);

      const branchStock = await prisma.branchStock.findUnique({
        where: { branchId_variantId: { branchId, variantId: item.variantId } },
      });
      if (!branchStock || branchStock.stockQty < item.quantity) {
        throw new Error(
          `Insufficient stock for ${variant.barcode}. Available: ${branchStock?.stockQty ?? 0}`
        );
      }

      // ✅ GST rate fetched from rules engine (not hardcoded)
      const gstRate = await getGSTRate(variant.sellingPrice, variant.product?.hsnCode);

      billItems.push({
        variant,
        quantity:     item.quantity,
        unitPrice:    variant.sellingPrice,
        itemDiscount: item.itemDiscount || 0,
        gstRate,
      });
    }

    /* ── CALCULATE BILL using shared service ── */
    const bill = calcBill({
      items: billItems.map(i => ({
        unitPrice:    i.unitPrice,
        quantity:     i.quantity,
        itemDiscount: i.itemDiscount,
        gstRate:      i.gstRate,
      })),
      billDiscount,
      customCharges,
      deliveryCharges,
      intraState,
    });

    /* ── VERIFY PAYMENT ── */
    const paidAmount = payments.reduce((s, p) => s + p.amount, 0);
    if (Math.abs(paidAmount - bill.totalAmount) > 1) {
      return res.status(400).json({
        message: `Payment mismatch. Expected ₹${bill.totalAmount}, received ₹${paidAmount}`,
      });
    }

    /* ── TRANSACTION ── */
    const result = await prisma.$transaction(async (tx) => {
      // Invoice sequence
      const year  = new Date().getFullYear().toString().slice(-2);
      const seq   = await tx.invoiceSequence.upsert({
        where:  { id: "INV" },
        update: { value: { increment: 1 }, year },
        create: { id: "INV", year, value: 1 },
      });
      const invoiceNo = `INV-${year}${String(seq.value).padStart(5, "0")}`;

      // Create sale with correct calculated values
      const sale = await tx.sale.create({
        data: {
          invoiceNo, saleType,
          customerName, mobileNumber,
          addressLine1, addressLine2, area, city, pincode, state, country,
          gstNumber,
          subTotal:        bill.subTotal,
          billDiscount:    bill.billDiscount,
          customCharges:   bill.customCharges,
          deliveryCharges: bill.deliveryCharges,
          totalAmount:     bill.totalAmount,
          branchId,
          items: {
            create: bill.lineItems.map((li, idx) => ({
              variantId:    billItems[idx].variant.id,
              quantity:     li.quantity,
              price:        li.unitPrice,
              gstPercent:   li.gstRate,
              gstAmount:    li.gstAmount,
              itemDiscount: li.itemDiscount,
              finalAmount:  li.finalAmount,
            })),
          },
          payments: { create: payments },
        },
        include: {
          items: {
            include: {
              variant: { include: { product: { include: { brand: true, category: true } } } },
            },
          },
          payments: true,
        },
      });

      // Deduct BranchStock
      const io = getIO();
      for (const bi of billItems) {
        const updated = await tx.branchStock.update({
          where: { branchId_variantId: { branchId, variantId: bi.variant.id } },
          data:  { stockQty: { decrement: bi.quantity } },
        });
        io.emit("stock:update", { variantId: bi.variant.id, branchId, quantity: updated.stockQty });
      }

      return sale;
    });

    // Audit log
    await logAudit({
      user:     req.user,
      action:   "CREATE",
      entity:   "SALE",
      entityId: result.id,
      newData:  { invoiceNo: result.invoiceNo, totalAmount: result.totalAmount },
      branchId: result.branchId,
      ipAddress: req.ip,
    });

    // Notification
    await notify(
      "New Sale",
      `Invoice ${result.invoiceNo} — ₹${result.totalAmount} by ${customerName}`,
      "SUCCESS",
      branchId
    );

    return res.status(201).json({ message: "Sale completed", sale: result });
  } catch (error) {
    console.error("createSale error:", error);
    return res.status(500).json({ message: error.message || "Sale failed" });
  }
};
