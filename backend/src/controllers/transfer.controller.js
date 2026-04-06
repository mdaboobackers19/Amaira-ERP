// ✅ COMPLETE: transfer.controller.js
// Multi-step workflow:
//   INVENTORY → creates request (PENDING)
//   Source INVENTORY MGR → approves → INITIATED
//   OWNER → approves → APPROVED (stock moves)
//   OWNER can also directly approve (skips INITIATED)
//   Comments stored on approve/reject
//   Email sent at every transition

import prisma from "../lib/prisma.js";
import { sendEmail } from "../utils/email.js";

// ── Helpers ─────────────────────────────────────────────────
const notifyUser = async (userId, title, message, branchId = null) => {
  try {
    await prisma.notification.create({
      data: { title, message, type: "INFO", branchId, status: "PENDING" },
    });
  } catch {}
};

const emailUser = async (userId, subject, html) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, firstName: true } });
    if (user?.email) await sendEmail(user.email, subject, html);
  } catch {}
};

const getTransferDetail = (id) =>
  prisma.stockTransfer.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          variant: { include: { product: { include: { brand: true } } } },
        },
      },
      fromBranch: true,
      toBranch:   true,
    },
  });

/* ─── CREATE TRANSFER ─── */
export const createTransfer = async (req, res) => {
  try {
    const { toBranchId, items, comment } = req.body;
    const fromBranchId = req.branchId;

    if (!toBranchId || !items?.length)
      return res.status(400).json({ message: "toBranchId and items[] are required" });
    if (fromBranchId === toBranchId)
      return res.status(400).json({ message: "Cannot transfer to the same branch" });

    // Validate stock
    for (const item of items) {
      if (!item.variantId || item.quantity < 1)
        return res.status(400).json({ message: "Each item needs variantId and quantity ≥ 1" });

      const stock = await prisma.branchStock.findUnique({
        where: { branchId_variantId: { branchId: fromBranchId, variantId: item.variantId } },
      });
      if (!stock || stock.stockQty < item.quantity) {
        const v = await prisma.productVariant.findUnique({ where: { id: item.variantId } });
        return res.status(400).json({
          message: `Insufficient stock for ${v?.barcode || item.variantId}. Available: ${stock?.stockQty ?? 0}`,
        });
      }
    }

    const transfer = await prisma.stockTransfer.create({
      data: {
        fromBranchId,
        toBranchId,
        createdBy: req.user.id,
        comment:   comment || null,
        status:    "PENDING",
        items: { create: items.map(i => ({ variantId: i.variantId, quantity: i.quantity })) },
      },
      include: {
        items:      { include: { variant: { include: { product: true } } } },
        fromBranch: true,
        toBranch:   true,
      },
    });

    // Notify + email OWNER
    const owner = await prisma.user.findFirst({ where: { role: "OWNER" } });
    if (owner) {
      const desc = transfer.items.map(i => `${i.variant?.product?.name} (${i.quantity})`).join(", ");
      await notifyUser(owner.id, "Transfer Request", `${transfer.fromBranch.name} → ${transfer.toBranch.name}: ${desc}`, fromBranchId);
      await emailUser(owner.id, "Stock Transfer Request — Amaira ERP", buildTransferEmail(transfer, "PENDING", req.user, null));
    }

    return res.status(201).json({ message: "Transfer request created", transfer });
  } catch (err) {
    console.error("createTransfer:", err);
    return res.status(500).json({ message: "Transfer creation failed" });
  }
};

/* ─── APPROVE TRANSFER ─── */
export const approveTransfer = async (req, res) => {
  try {
    const { transferId, comment } = req.body;
    if (!transferId) return res.status(400).json({ message: "transferId is required" });

    const transfer = await getTransferDetail(transferId);
    if (!transfer) return res.status(404).json({ message: "Transfer not found" });

    // Already processed
    if (["APPROVED", "REJECTED"].includes(transfer.status)) {
      return res.status(400).json({ message: `This request is already ${transfer.status}` });
    }

    const isOwner = req.user.role === "OWNER";

    // ── OWNER → go directly to APPROVED (skip INITIATED) ──
    if (isOwner) {
      const result = await prisma.$transaction(async (tx) => {
        for (const item of transfer.items) {
          const fromStock = await tx.branchStock.findUnique({
            where: { branchId_variantId: { branchId: transfer.fromBranchId, variantId: item.variantId } },
          });
          if (!fromStock || fromStock.stockQty < item.quantity) {
            throw new Error(`Insufficient stock for ${item.variant?.product?.name}`);
          }
          await tx.branchStock.update({
            where: { branchId_variantId: { branchId: transfer.fromBranchId, variantId: item.variantId } },
            data:  { stockQty: { decrement: item.quantity } },
          });
          await tx.branchStock.upsert({
            where:  { branchId_variantId: { branchId: transfer.toBranchId, variantId: item.variantId } },
            update: { stockQty: { increment: item.quantity } },
            create: { branchId: transfer.toBranchId, variantId: item.variantId, stockQty: item.quantity },
          });
        }
        return tx.stockTransfer.update({
          where: { id: transferId },
          data: {
            status:           "APPROVED",
            approvedBy:       req.user.id,
            approvalAt:       new Date(),
            approvalComment:  comment || null,
          },
        });
      });

      // Notify requester
      await notifyUser(transfer.createdBy, "Transfer Approved ✅",
        `Your transfer from ${transfer.fromBranch.name} → ${transfer.toBranch.name} was approved.`);
      await emailUser(transfer.createdBy, "Transfer Approved — Amaira ERP",
        buildTransferEmail(transfer, "APPROVED", req.user, comment));

      return res.json({ message: "Transfer approved and stock moved", transfer: result });
    }

    // ── INVENTORY → move PENDING → INITIATED ──
    if (transfer.status === "PENDING") {
      const updated = await prisma.stockTransfer.update({
        where: { id: transferId },
        data: {
          status:          "INITIATED",
          initiatedBy:     req.user.id,
          initiatedAt:     new Date(),
          initiateComment: comment || null,
        },
      });

      const owner = await prisma.user.findFirst({ where: { role: "OWNER" } });
      if (owner) {
        await notifyUser(owner.id, "Transfer Initiated — Owner Action Required",
          `Transfer ${transfer.fromBranch.name} → ${transfer.toBranch.name} needs final approval.`);
        await emailUser(owner.id, "[Action Required] Transfer Initiated — Amaira ERP",
          buildTransferEmail(transfer, "INITIATED", req.user, comment));
      }

      return res.json({ message: "Transfer initiated — awaiting Owner approval", transfer: updated });
    }

    return res.status(400).json({ message: "Cannot approve this transfer in its current state" });
  } catch (err) {
    console.error("approveTransfer:", err);
    return res.status(400).json({ message: err.message || "Approval failed" });
  }
};

/* ─── REJECT TRANSFER ─── */
export const rejectTransfer = async (req, res) => {
  try {
    const { transferId, comment } = req.body;

    const transfer = await getTransferDetail(transferId);
    if (!transfer) return res.status(404).json({ message: "Transfer not found" });
    if (transfer.status === "APPROVED")
      return res.status(400).json({ message: "Cannot reject an already approved transfer" });
    if (transfer.status === "REJECTED")
      return res.status(400).json({ message: "Transfer already rejected" });

    const updated = await prisma.stockTransfer.update({
      where: { id: transferId },
      data: {
        status:            "REJECTED",
        rejectedBy:        req.user.id,
        rejectionAt:       new Date(),
        rejectionComment:  comment || null,
      },
    });

    // Notify requester
    await notifyUser(transfer.createdBy, "Transfer Rejected ❌",
      `Your transfer from ${transfer.fromBranch.name} → ${transfer.toBranch.name} was rejected.${comment ? ` Reason: ${comment}` : ""}`);
    await emailUser(transfer.createdBy, "Transfer Rejected — Amaira ERP",
      buildTransferEmail(transfer, "REJECTED", req.user, comment));

    return res.json({ message: "Transfer rejected", transfer: updated });
  } catch (err) {
    return res.status(500).json({ message: "Rejection failed" });
  }
};

/* ─── LIST TRANSFERS ─── */
export const listTransfers = async (req, res) => {
  try {
    const branchId = req.branchId;
    const isOwner  = req.user.role === "OWNER";

    // Owner sees all transfers; others see branch-related only
    const where = isOwner
      ? {}
      : { OR: [{ fromBranchId: branchId }, { toBranchId: branchId }] };

    const transfers = await prisma.stockTransfer.findMany({
      where,
      include: {
        items: {
          include: {
            variant: { include: { product: { include: { brand: true } } } },
          },
        },
        fromBranch: true,
        toBranch:   true,
      },
      orderBy: { createdAt: "desc" },
    });

    // ── Enrich with user metadata ─────────────────────────
    const userIds = [...new Set(transfers.flatMap(t =>
      [t.createdBy, t.approvedBy, t.rejectedBy, t.initiatedBy].filter(Boolean)
    ))];

    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true, employeeId: true, role: true },
        })
      : [];
    const userMap = Object.fromEntries(users.map(u => [u.id, u]));

    const enriched = transfers.map(t => ({
      ...t,
      createdByUser:   userMap[t.createdBy]   || null,
      approvedByUser:  userMap[t.approvedBy]  || null,
      rejectedByUser:  userMap[t.rejectedBy]  || null,
      initiatedByUser: userMap[t.initiatedBy] || null,
    }));

    return res.json(enriched);
  } catch (err) {
    console.error("listTransfers:", err);
    return res.status(500).json({ message: "Failed to fetch transfers" });
  }
};

/* ─── EMAIL BUILDER ─── */
function buildTransferEmail(transfer, status, actor, comment) {
  const statusColors = {
    PENDING:   "#f59e0b",
    INITIATED: "#3b82f6",
    APPROVED:  "#006a6a",
    REJECTED:  "#ac3434",
  };
  const statusIcons = {
    PENDING: "⏳", INITIATED: "🔄", APPROVED: "✅", REJECTED: "❌",
  };
  const color   = statusColors[status] || "#596065";
  const icon    = statusIcons[status]  || "ℹ️";
  const actorName = `${actor.firstName} ${actor.lastName || ""}`.trim();
  const itemList  = (transfer.items || []).map(i =>
    `<li style="margin:4px 0;color:#1a2332;">${i.variant?.product?.name || "—"} — ${i.variant?.size}/${i.variant?.color} × ${i.quantity}</li>`
  ).join("");

  return `
    <div style="font-family:Inter,Arial,sans-serif;max-width:580px;margin:0 auto;background:#f7f9fc;padding:24px;border-radius:12px;">
      <div style="background:${color};padding:18px 20px;border-radius:8px 8px 0 0;">
        <h2 style="color:#fff;margin:0;font-size:17px;">${icon} Transfer ${status}</h2>
      </div>
      <div style="background:#fff;border-radius:0 0 8px 8px;padding:20px;">
        <p style="color:#596065;font-size:14px;">
          <strong style="color:#1a2332;">${actorName}</strong> ${status === "PENDING" ? "requested" : status === "INITIATED" ? "initiated" : status === "APPROVED" ? "approved" : "rejected"} a stock transfer.
        </p>
        <div style="background:#f1f4f7;border-radius:6px;padding:12px;margin:12px 0;">
          <p style="margin:0 0 8px;font-size:12px;color:#596065;">
            <strong>${transfer.fromBranch?.name}</strong> → <strong>${transfer.toBranch?.name}</strong>
          </p>
          <ul style="margin:0;padding-left:16px;font-size:13px;">${itemList}</ul>
        </div>
        ${comment ? `<div style="border-left:3px solid ${color};padding:8px 12px;margin:8px 0;background:#f9fafb;border-radius:0 6px 6px 0;"><p style="margin:0;font-size:13px;color:#596065;">Comment: <em>${comment}</em></p></div>` : ""}
        <p style="color:#acb3b8;font-size:11px;margin-top:16px;">Amaira ERP</p>
      </div>
    </div>`;
}
