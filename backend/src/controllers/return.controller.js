// ✅ FIXED: return.controller.js
// Root cause of transaction error:
//   1. Used new PrismaClient() instead of singleton → connection pool exhaustion
//   2. Deep nested include inside $transaction causes Prisma client issues in some versions
//   Fix: Use singleton + fetch full return OUTSIDE the transaction

import prisma from "../lib/prisma.js";
import { calcReturnRefund, round2 } from "../services/gst.service.js";
import { logAudit } from "../services/audit.service.js";

const notify = async (title, message, type = "INFO", branchId = null) => {
  try {
    await prisma.notification.create({
      data: { title, message, type, branchId, status: "PENDING" },
    });
  } catch {}
};

/* ─── CREATE RETURN ─── */
export const createReturn = async (req, res) => {
  try {
    const { saleId, items, reason } = req.body;
    const branchId = req.branchId;

    if (!items || items.length === 0)
      return res.status(400).json({ message: "No return items provided" });

    if (!reason?.trim())
      return res.status(400).json({ message: "Return reason is required" });

    if (!branchId)
      return res.status(400).json({ message: "Branch not selected" });

    // ── Validate outside transaction first ──────────────────
    const sale = await prisma.sale.findUnique({
      where:   { id: saleId },
      include: {
        items: {
          include: {
            variant: { include: { product: { include: { brand: true, category: true } } } },
          },
        },
      },
    });

    if (!sale) return res.status(404).json({ message: "Sale not found" });

    const returnItemsForCalc = [];
    const returnItemsData    = [];

    for (const item of items) {
      const saleItem = sale.items.find(si => si.id === item.saleItemId);
      if (!saleItem)
        return res.status(400).json({ message: `Invalid sale item ID: ${item.saleItemId}` });

      const availableToReturn = saleItem.quantity - (saleItem.returnedQty || 0);
      if (item.quantity < 1)
        return res.status(400).json({ message: "Return quantity must be at least 1" });

      if (item.quantity > availableToReturn) {
        return res.status(400).json({
          message: `Return qty (${item.quantity}) exceeds available (${availableToReturn}) for ${saleItem.variant?.product?.name || "item"}`,
        });
      }

      returnItemsForCalc.push({ saleItem, returnQty: item.quantity });
      returnItemsData.push({ saleItemId: saleItem.id, quantity: item.quantity });
    }

    // ── Calculate refund BEFORE transaction ─────────────────
    const { refundAmount, refundTaxable, refundGST } = calcReturnRefund(returnItemsForCalc);

    // ── Execute atomic transaction (minimal operations only) ─
    let returnId;
    await prisma.$transaction(async (tx) => {
      for (const item of returnItemsForCalc) {
        // Update returnedQty
        await tx.saleItem.update({
          where: { id: item.saleItem.id },
          data:  { returnedQty: { increment: item.returnQty } },
        });

        // Return stock to BranchStock
        await tx.branchStock.upsert({
          where:  { branchId_variantId: { branchId, variantId: item.saleItem.variantId } },
          update: { stockQty: { increment: item.returnQty } },
          create: { branchId, variantId: item.saleItem.variantId, stockQty: item.returnQty },
        });
      }

      // Create return record (simple — no nested include inside transaction)
      const returnRecord = await tx.return.create({
        data: {
          saleId,
          refundAmount,
          reason,
          items: { create: returnItemsData },
        },
      });

      returnId = returnRecord.id;
    });

    // ── Fetch full return WITH details OUTSIDE transaction ───
    const fullReturn = await prisma.return.findUnique({
      where: { id: returnId },
      include: {
        items: {
          include: {
            saleItem: {
              include: {
                variant: {
                  include: {
                    product: { include: { brand: true, category: true } },
                  },
                },
              },
            },
          },
        },
        sale: {
          select: { invoiceNo: true, customerName: true },
        },
      },
    });

    // ── Audit log ────────────────────────────────────────────
    await logAudit({
      user:      req.user,
      action:    "CREATE",
      entity:    "RETURN",
      entityId:  returnId,
      newData:   { saleId, refundAmount, reason, items: returnItemsData.length },
      branchId,
      ipAddress: req.ip,
    });

    await notify(
      "Return Processed",
      `Return for ${sale.invoiceNo} — Refund ₹${refundAmount}`,
      "WARNING",
      branchId
    );

    return res.status(201).json({
      message: "Return processed successfully",
      return:  { ...fullReturn, refundTaxable, refundGST },
    });
  } catch (error) {
    console.error("createReturn error:", error);
    return res.status(400).json({ message: error.message || "Return failed" });
  }
};

/* ─── GET RETURNS ─── */
export const getReturns = async (req, res) => {
  try {
    const branchId = req.branchId;
    const returns  = await prisma.return.findMany({
      where:   { sale: { branchId } },
      include: {
        sale:  { select: { invoiceNo: true, customerName: true, totalAmount: true } },
        items: {
          include: {
            saleItem: {
              include: {
                variant: { include: { product: { include: { brand: true } } } },
              },
            },
          },
        },
      },
      orderBy: { returnDate: "desc" },
    });
    return res.json(returns);
  } catch (err) {
    console.error("getReturns error:", err);
    return res.status(500).json({ message: "Failed to fetch returns" });
  }
};
