//backend/src/controllers/stock.controller.js

import { PrismaClient } from "@prisma/client";
import { sendEmail } from "../utils/email.js";
import { logAudit } from "../services/audit.service.js";
import jwt from "jsonwebtoken";

const prisma = new PrismaClient();

/*
====================================================
CREATE STOCK ENTRY
====================================================
*/
export const createStockEntry = async (req, res) => {
  try {
    const { variantId, quantity, type } = req.body;
	const branchId = req.branchId;

    if (!variantId || !quantity || !type) {
      return res.status(400).json({
        message: "variantId, quantity and type are required",
      });
    }

    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        product: {
          include: { brand: true }
        }
      }
    });

    if (!variant) {
      return res.status(404).json({ message: "Variant not found" });
    }

    const autoApprove =
      process.env.AUTO_APPROVE_STOCK === "true" ||
      req.user.role === "OWNER";

    const movement = await prisma.stockMovement.create({
      data: {
		branchId,
        variantId,
        quantity: parseInt(quantity),
        type,
        status: autoApprove ? "APPROVED" : "PENDING",
        createdBy: req.user.id,
        approvedBy: autoApprove ? req.user.id : null,
        approvalAt: autoApprove ? new Date() : null,
      },
    });
	
	 // Updated Branch Logic

    if (autoApprove) {
      await prisma.branchStock.upsert({
        where: {
          branchId_variantId: {
            branchId,
            variantId,
          },
        },
        update: {
          stockQty: { increment: parseInt(quantity) },
        },
        create: {
          branchId,
          variantId,
          stockQty: parseInt(quantity),
        },
      });
    } else {
      // Send email to OWNER
		const approvalToken = jwt.sign(
		{
			movementId: movement.id,
			action: "approve",
		},
		process.env.APPROVAL_SECRET,
		{ expiresIn: process.env.APPROVAL_EXPIRE }
		);
		
		const rejectToken = jwt.sign(
		{
			movementId: movement.id,
			action: "reject",
		},
		process.env.APPROVAL_SECRET,
		{ expiresIn: process.env.APPROVAL_EXPIRE }
		);
		
		const approveLink = `${process.env.APP_BASE_URL}/api/stock/secure-action?token=${approvalToken}`;
		const rejectLink = `${process.env.APP_BASE_URL}/api/stock/secure-action?token=${rejectToken}`;
	  

      const html = `
        <h2>New Stock Entry Pending Approval</h2>
        <p><strong>Product:</strong> ${variant.product.name}</p>
        <p><strong>Brand:</strong> ${variant.product.brand.brandCode}</p>
        <p><strong>Size:</strong> ${variant.size}</p>
        <p><strong>Color:</strong> ${variant.color}</p>
        <p><strong>Quantity:</strong> ${quantity}</p>
        <br/>
        <a href="${approveLink}" style="padding:10px 15px;background:green;color:white;text-decoration:none;">Approve</a>
        <a href="${rejectLink}" style="padding:10px 15px;background:red;color:white;text-decoration:none;margin-left:10px;">Reject</a>
      `;

      await sendEmail(
        process.env.OWNER_EMAIL,
        "Stock Approval Required",
        html
      );
    }

    res.status(201).json({
      message: autoApprove
        ? "Stock created and auto-approved"
        : "Stock entry created and pending approval",
      movement,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};


/*
====================================================
APPROVE STOCK
====================================================
*/
export const approveStockEntry = async (req, res) => {
  try {
    const { movementId, comment } = req.body;

    const result = await prisma.$transaction(async (tx) => {

      const movement = await tx.stockMovement.findUnique({
        where: { id: movementId },
      });

      if (!movement || movement.status !== "PENDING") {
        throw new Error("Invalid or already processed movement");
      }

      // 1️⃣ Update Stock
	  // Updated Branch Logic
      await tx.branchStock.upsert({
			where: {
				branchId_variantId: {
				branchId: movement.branchId,
				variantId: movement.variantId,
				},
			},
			update: {
				stockQty: { increment: movement.quantity },
			},
			create: {
				branchId: movement.branchId,
				variantId: movement.variantId,
				stockQty: movement.quantity,
			},
			});
			
      // 2️⃣ Update Movement
      const updated = await tx.stockMovement.update({
        where: { id: movementId },
        data: {
          status: "APPROVED",
          approvedBy: req.user.id,
          approvalComment: comment || null,
          approvalAt: new Date(),
        },
      });

      return updated;
    });

    // Email outside transaction
    const movement = await prisma.stockMovement.findUnique({
      where: { id: movementId },
    });

    const creator = await prisma.user.findUnique({
      where: { id: movement.createdBy },
    });

    const html = `
      <h2>Stock Approved</h2>
      <p>Movement ID: ${movementId}</p>
      <p>Approved By: ${req.user.id}</p>
      <p>Comment: ${comment || "No comment"}</p>
    `;

    await sendEmail(
      creator.email,
      "Stock Approved",
      html
    );
	await logAudit({
	  user: req.user,
	  action: "APPROVE",
	  entity: "STOCK_MOVEMENT",
	  entityId: movementId,
	  oldData: { status: "PENDING" },
	  newData: { status: "APPROVED" },
	  branchId: movement.branchId,
	  ipAddress: req.ip
	});

    res.json({
      message: "Stock approved successfully",
      updated: result,
    });

  } catch (error) {
    res.status(400).json({
      message: error.message || "Approval failed",
    });
  }
};

/*
====================================================
REJECT STOCK
====================================================
*/
export const rejectStockEntry = async (req, res) => {
  try {
    const { movementId, comment } = req.body;

    if (!comment) {
      return res.status(400).json({
        message: "Rejection comment required",
      });
    }

    const movement = await prisma.stockMovement.findUnique({
      where: { id: movementId },
    });

    if (!movement || movement.status !== "PENDING") {
      return res.status(400).json({
        message: "Invalid or already processed movement",
      });
    }

    const updated = await prisma.stockMovement.update({
      where: { id: movementId },
      data: {
        status: "REJECTED",
        rejectedBy: req.user.id,
        rejectionComment: comment,
        rejectionAt: new Date(),
      },
    });

    const creator = await prisma.user.findUnique({
      where: { id: movement.createdBy },
    });

    const html = `
      <h2>Stock Rejected</h2>
      <p>Movement ID: ${movementId}</p>
      <p>Rejected By: ${req.user.id}</p>
      <p>Reason: ${comment}</p>
    `;

    await sendEmail(
      creator.email,
      "Stock Rejected",
      html
    );

    res.json({
      message: "Stock rejected successfully",
      updated,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
export const secureStockAction = async (req, res) => {
  try {
    const { token } = req.query;

    const decoded = jwt.verify(token, process.env.APPROVAL_SECRET);

    const movement = await prisma.stockMovement.findUnique({
      where: { id: decoded.movementId },
    });

    if (!movement || movement.status !== "PENDING") {
      return res.status(400).send("Invalid or expired action.");
    }

    if (decoded.action === "approve") {
      await prisma.branchStock.upsert({
		where: {
			branchId_variantId: {
			branchId: movement.branchId,
			variantId: movement.variantId,
			},
		},
		update: {
			stockQty: { increment: movement.quantity },
		},
		create: {
			branchId: movement.branchId,
			variantId: movement.variantId,
			stockQty: movement.quantity,
		},
		});

      await prisma.stockMovement.update({
        where: { id: movement.id },
        data: {
          status: "APPROVED",
          approvalAt: new Date(),
        },
      });

      return res.send("Stock Approved Successfully.");
    }

    if (decoded.action === "reject") {
      await prisma.stockMovement.update({
        where: { id: movement.id },
        data: {
          status: "REJECTED",
          rejectionAt: new Date(),
        },
      });

      return res.send("Stock Rejected Successfully.");
    }

  } catch (error) {
    return res.status(400).send("Invalid or expired token.");
  }
};
export const getPendingStock = async (req, res) => {
  try {
    const pending = await prisma.stockMovement.findMany({
      where: { status: "PENDING" },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json(pending);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};
export const getStockLedger = async (req, res) => {
  try {
    const { variantId, fromDate, toDate } = req.query;

    let filter = {};

    if (variantId) {
      filter.variantId = variantId;
    }

    if (fromDate && toDate) {
      filter.createdAt = {
        gte: new Date(fromDate),
        lte: new Date(toDate),
      };
    }

    const ledger = await prisma.stockMovement.findMany({
      where: filter,
      include: {
        variant: {
          include: {
            product: {
              include: { brand: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json(ledger);

  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};