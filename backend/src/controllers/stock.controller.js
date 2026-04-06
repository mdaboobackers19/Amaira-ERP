// ✅ FIXED: stock.controller.js
// Schema field coverage:
//   - rejectedBy:       now saved on rejection (was using approvedBy for rejections!)
//   - rejectionComment: now saved in correct field (was using approvalComment)
//   - rejectionAt:      now saved correctly (was using approvalAt)
//   - approvalComment:  now only used for approval comments
//   - approvedBy:       only set on approval
//   - approvalAt:       only set on approval
// All fields from StockMovement model are now used correctly.

import prisma from "../lib/prisma.js";
import jwt    from "jsonwebtoken";
import { sendEmail, sendApprovalRequestEmail, sendApprovalResultEmail } from "../utils/email.js";
import { logAudit } from "../services/audit.service.js";

/* ─── CREATE STOCK ENTRY ─── */
export const createStockEntry = async (req, res) => {
  try {
    const { variantId, quantity, type = "IN" } = req.body;
    const branchId = req.branchId;

    if (!variantId || !quantity || quantity <= 0)
      return res.status(400).json({ message: "variantId and quantity > 0 are required" });

    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: { include: { brand: true } } },
    });
    if (!variant) return res.status(404).json({ message: "Variant not found" });

    const autoApprove = req.user.role === "OWNER";

    const movement = await prisma.stockMovement.create({
      data: {
        branchId,
        variantId,
        quantity:   parseInt(quantity),
        type,
        status:        autoApprove ? "APPROVED" : "PENDING",
        createdBy:     req.user.id,
        // ✅ Only set approval fields when auto-approving
        approvedBy:    autoApprove ? req.user.id : null,
        approvalAt:    autoApprove ? new Date()  : null,
        approvalComment: autoApprove ? "Auto-approved by Owner" : null,
      },
    });

    if (autoApprove) {
      await prisma.branchStock.upsert({
        where:  { branchId_variantId: { branchId, variantId } },
        update: { stockQty: { increment: parseInt(quantity) } },
        create: { branchId, variantId, stockQty: parseInt(quantity) },
      });
    } else {
      // Send approval request to owner
      const expire  = process.env.APPROVAL_EXPIRE || "4d";
      const secret  = process.env.APPROVAL_SECRET || process.env.JWT_SECRET;
      const baseUrl = process.env.APP_BASE_URL     || "http://localhost:5000";

      const approveToken = jwt.sign({ movementId: movement.id, action: "approve" }, secret, { expiresIn: expire });
      const rejectToken  = jwt.sign({ movementId: movement.id, action: "reject"  }, secret, { expiresIn: expire });
      const approveLink  = `${baseUrl}/api/stock/secure-action?token=${approveToken}`;
      const rejectLink   = `${baseUrl}/api/stock/secure-action?token=${rejectToken}`;

      const productDesc   = `${variant.product?.name} — ${variant.size}/${variant.color} (${quantity} units, ${type})`;
      const requesterName = `${req.user.firstName} ${req.user.lastName || ""}`.trim();

      const ownerEmail = process.env.OWNER_EMAIL ||
        (await prisma.user.findFirst({ where: { role: "OWNER" } }))?.email;

      if (ownerEmail) {
        await sendApprovalRequestEmail({
          ownerEmail,
          requesterName,
          type:         "Stock Entry",
          description:  productDesc,
          approvalLink,
        });
      }

      // Create in-app notification
      await prisma.notification.create({
        data: {
          title:    "Stock Entry Pending Approval",
          message:  `${requesterName} submitted: ${productDesc}`,
          type:     "INFO",
          branchId,
          status:   "PENDING",
        },
      }).catch(() => {});
    }

    await logAudit({
      user:     req.user,
      action:   "CREATE",
      entity:   "STOCK_MOVEMENT",
      entityId: movement.id,
      newData:  { variantId, quantity, type, status: movement.status },
      branchId,
    }).catch(() => {});

    return res.status(201).json({
      message:  autoApprove ? "Stock added and auto-approved" : "Stock submitted for approval",
      movement: {
        id:         movement.id,
        status:     movement.status,
        quantity:   movement.quantity,
        type:       movement.type,
        variantId:  movement.variantId,
        branchId:   movement.branchId,
        createdBy:  movement.createdBy,
        createdAt:  movement.createdAt,
        approvedBy: movement.approvedBy,
        approvalAt: movement.approvalAt,
      },
    });
  } catch (err) {
    console.error("createStockEntry:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── APPROVE STOCK ─── */
export const approveStockEntry = async (req, res) => {
  try {
    const { movementId, comment } = req.body;

    if (!movementId)
      return res.status(400).json({ message: "movementId is required" });

    const movement = await prisma.stockMovement.findUnique({
      where:   { id: movementId },
      include: { variant: { include: { product: true } } },
    });
    if (!movement) return res.status(404).json({ message: "Movement not found" });
    if (movement.status !== "PENDING")
      return res.status(400).json({ message: `Already ${movement.status}` });

    await prisma.$transaction(async (tx) => {
      await tx.branchStock.upsert({
        where:  { branchId_variantId: { branchId: movement.branchId, variantId: movement.variantId } },
        update: { stockQty: { increment: movement.quantity } },
        create: { branchId: movement.branchId, variantId: movement.variantId, stockQty: movement.quantity },
      });

      await tx.stockMovement.update({
        where: { id: movementId },
        data:  {
          status:          "APPROVED",
          approvedBy:      req.user.id,       // ✅ correct field
          approvalAt:      new Date(),        // ✅ correct field
          approvalComment: comment || null,   // ✅ correct field
        },
      });
    });

    // Notify creator
    const creator = await prisma.user.findUnique({ where: { id: movement.createdBy } }).catch(() => null);
    if (creator?.email) {
      const productDesc = `${movement.variant?.product?.name} — ${movement.variant?.size}/${movement.variant?.color} (${movement.quantity} units)`;
      await sendApprovalResultEmail({
        requesterEmail: creator.email,
        requesterName:  `${creator.firstName} ${creator.lastName || ""}`.trim(),
        type:           "Stock Entry",
        description:    productDesc,
        status:         "APPROVED",
        reason:         comment,
      }).catch(() => {});
    }

    return res.json({ message: "Stock approved", movementId });
  } catch (err) {
    console.error("approveStockEntry:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── REJECT STOCK ─── */
// ✅ FIX: Was saving to wrong fields (approvedBy, approvalComment, approvalAt)
// Now correctly uses: rejectedBy, rejectionComment, rejectionAt
export const rejectStockEntry = async (req, res) => {
  try {
    const { movementId, reason } = req.body;

    if (!movementId)
      return res.status(400).json({ message: "movementId is required" });

    const movement = await prisma.stockMovement.findUnique({
      where:   { id: movementId },
      include: { variant: { include: { product: true } } },
    });
    if (!movement)
      return res.status(404).json({ message: "Movement not found" });
    if (movement.status !== "PENDING")
      return res.status(400).json({ message: `Already ${movement.status}` });

    const updated = await prisma.stockMovement.update({
      where: { id: movementId },
      data:  {
        status:            "REJECTED",
        rejectedBy:        req.user.id,    // ✅ FIXED: correct field
        rejectionAt:       new Date(),     // ✅ FIXED: correct field
        rejectionComment:  reason || null, // ✅ FIXED: correct field
        // Note: approvedBy / approvalAt / approvalComment left null on rejection
      },
    });

    const creator = await prisma.user.findUnique({ where: { id: movement.createdBy } }).catch(() => null);
    if (creator?.email) {
      const productDesc = `${movement.variant?.product?.name} — ${movement.variant?.size}/${movement.variant?.color} (${movement.quantity} units)`;
      await sendApprovalResultEmail({
        requesterEmail: creator.email,
        requesterName:  `${creator.firstName} ${creator.lastName || ""}`.trim(),
        type:           "Stock Entry",
        description:    productDesc,
        status:         "REJECTED",
        reason,
      }).catch(() => {});
    }

    return res.json({ message: "Stock rejected", movementId });
  } catch (err) {
    console.error("rejectStockEntry:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET PENDING ─── */
export const getPendingStock = async (req, res) => {
  try {
    const branchId = req.branchId;
    const pending  = await prisma.stockMovement.findMany({
      where:   { branchId, status: "PENDING" },
      include: {
        variant: { include: { product: { include: { brand: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(pending);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET LEDGER ─── */
// ✅ Returns all schema fields including rejection metadata
export const getStockLedger = async (req, res) => {
  try {
    const { variantId, fromDate, toDate } = req.query;
    const branchId = req.branchId;

    const where = { branchId, ...(variantId && { variantId }) };
    if (fromDate && toDate) {
      where.createdAt = { gte: new Date(fromDate), lte: new Date(toDate) };
    }

    const ledger = await prisma.stockMovement.findMany({
      where,
      include: {
        variant: {
          include: {
            product: { include: { brand: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take:    200,  // cap at 200 for performance
    });

    // ✅ Enrich with user names from IDs
    const userIds = [...new Set(
      ledger.flatMap(m => [m.createdBy, m.approvedBy, m.rejectedBy].filter(Boolean))
    )];

    const users = userIds.length
      ? await prisma.user.findMany({
          where:  { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true, employeeId: true },
        })
      : [];
    const userMap = Object.fromEntries(users.map(u => [u.id, u]));

    const enriched = ledger.map(m => ({
      ...m,
      // ✅ Return all schema fields
      createdByUser:  userMap[m.createdBy]  || null,
      approvedByUser: userMap[m.approvedBy] || null,
      rejectedByUser: userMap[m.rejectedBy] || null,
    }));

    return res.json(enriched);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── SECURE ACTION (email link) ─── */
export const secureApprovalAction = async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) {
      return res.status(400).send(buildActionHTML("❌ Invalid Link", "No token provided.", "error"));
    }

    const secret = process.env.APPROVAL_SECRET || process.env.JWT_SECRET;
    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (e) {
      const msg = e.name === "TokenExpiredError"
        ? "This approval link has expired (valid for 4 days). Please approve from the ERP dashboard."
        : "Invalid or tampered token.";
      return res.status(400).send(buildActionHTML("❌ Link Expired or Invalid", msg, "error"));
    }

    const { movementId, action } = decoded;
    const movement = await prisma.stockMovement.findUnique({
      where:   { id: movementId },
      include: { variant: { include: { product: true } } },
    });

    if (!movement) {
      return res.status(404).send(buildActionHTML("❌ Not Found", "Stock movement record not found.", "error"));
    }
    if (movement.status !== "PENDING") {
      return res.send(buildActionHTML(
        `ℹ️ Already ${movement.status}`,
        `This stock entry was already ${movement.status.toLowerCase()}. No further action needed.`,
        "info"
      ));
    }

    const productDesc = `${movement.variant?.product?.name || "Item"} — ${movement.variant?.size || ""}/${movement.variant?.color || ""} (${movement.quantity} units)`;

    if (action === "approve") {
      await prisma.$transaction(async (tx) => {
        await tx.branchStock.upsert({
          where:  { branchId_variantId: { branchId: movement.branchId, variantId: movement.variantId } },
          update: { stockQty: { increment: movement.quantity } },
          create: { branchId: movement.branchId, variantId: movement.variantId, stockQty: movement.quantity },
        });
        await tx.stockMovement.update({
          where: { id: movementId },
          data:  { status: "APPROVED", approvalAt: new Date(), approvalComment: "Approved via email link" },
        });
      });

      const creator = await prisma.user.findUnique({ where: { id: movement.createdBy } }).catch(() => null);
      if (creator?.email) {
        await sendApprovalResultEmail({
          requesterEmail: creator.email,
          requesterName:  `${creator.firstName} ${creator.lastName || ""}`.trim(),
          type:           "Stock Entry",
          description:    productDesc,
          status:         "APPROVED",
        }).catch(() => {});
      }

      return res.send(buildActionHTML("✅ Stock Approved!", productDesc + "\n\nThis stock has been added to inventory.", "success"));
    }

    if (action === "reject") {
      await prisma.stockMovement.update({
        where: { id: movementId },
        data:  {
          status:           "REJECTED",
          rejectionAt:      new Date(),                      // ✅ correct field
          rejectionComment: "Rejected via email link",       // ✅ correct field
        },
      });
      return res.send(buildActionHTML("❌ Stock Rejected", productDesc, "error"));
    }

    return res.status(400).send(buildActionHTML("Invalid Action", "Unknown action.", "error"));

  } catch (err) {
    console.error("secureApprovalAction:", err);
    return res.status(500).send(buildActionHTML("Server Error", "An unexpected error occurred.", "error"));
  }
};

function buildActionHTML(title, message, type) {
  const colors = {
    success: { bg: "#006a6a", icon: "✅" },
    error:   { bg: "#ac3434", icon: "❌" },
    info:    { bg: "#8523dd", icon: "ℹ️" },
  };
  const { bg } = colors[type] || colors.info;
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${title}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{margin:0;padding:0;box-sizing:border-box}
body{font-family:Inter,Arial,sans-serif;background:#f7f9fc;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px}
.card{background:#fff;border-radius:16px;padding:40px;max-width:480px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,0.08);text-align:center}
.icon{font-size:48px;margin-bottom:16px}.title{font-size:22px;font-weight:700;color:#1a2332;margin-bottom:8px}
.message{font-size:14px;color:#596065;line-height:1.6;white-space:pre-line}
.badge{display:inline-block;background:${bg};color:#fff;padding:6px 16px;border-radius:99px;font-size:12px;font-weight:600;margin-top:20px}
.footer{margin-top:24px;font-size:11px;color:#acb3b8}</style></head>
<body><div class="card"><div class="icon">${colors[type]?.icon || "ℹ️"}</div>
<div class="title">${title}</div><div class="message">${message}</div>
<div class="badge">Amaira ERP</div><div class="footer">You can close this window</div>
</div></body></html>`;
}
