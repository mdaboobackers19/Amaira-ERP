import prisma from "../../../config/prisma.js";
import { sendEmail } from "../../../utils/email.js";
import { logAudit } from "../../../services/audit.service.js";
import jwt from "jsonwebtoken";

/*
====================================================
GET INVENTORY STOCK
====================================================
*/

export const getStock = async (req, res) => {

  try {

    const stock = await prisma.branchStock.findMany({

      where: {
        branchId: req.branchId
      },

      include: {

        variant: {
          include: {
            product: true
          }
        }

      }

    });

    const result = stock.map(s => ({

      id: s.id,
      variantId: s.variantId,
      productName: s.variant.product.name,
      barcode: s.variant.barcode,
      size: s.variant.size,
      color: s.variant.color,
      quantity: s.stockQty

    }));

    res.json(result);

  }

  catch (err) {

    console.error(err);

    res.status(500).json({
      message: "Failed to fetch stock"
    });

  }

};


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
        message: "variantId, quantity, type required"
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

      return res.status(404).json({
        message: "Variant not found"
      });

    }

    const autoApprove =
      process.env.AUTO_APPROVE_STOCK === "true" ||
      req.user.role === "OWNER";

    const movement = await prisma.stockMovement.create({

      data: {

        branchId,
        variantId,
        quantity: Number(quantity),
        type,

        status: autoApprove ? "APPROVED" : "PENDING",

        createdBy: req.user.id,
        approvedBy: autoApprove ? req.user.id : null,
        approvalAt: autoApprove ? new Date() : null

      }

    });

    /*
    -------------------------------------
    AUTO APPROVE FLOW
    -------------------------------------
    */

    if (autoApprove) {

      await prisma.branchStock.upsert({

        where: {

          branchId_variantId: {
            branchId,
            variantId
          }

        },

        update: {

          stockQty: { increment: Number(quantity) }

        },

        create: {

          branchId,
          variantId,
          stockQty: Number(quantity)

        }

      });

    }

    /*
    -------------------------------------
    APPROVAL EMAIL FLOW
    -------------------------------------
    */

    else {

      const approveToken = jwt.sign(

        { movementId: movement.id, action: "approve" },
        process.env.APPROVAL_SECRET,
        { expiresIn: process.env.APPROVAL_EXPIRE }

      );

      const rejectToken = jwt.sign(

        { movementId: movement.id, action: "reject" },
        process.env.APPROVAL_SECRET,
        { expiresIn: process.env.APPROVAL_EXPIRE }

      );

      const approveLink =
        `${process.env.APP_BASE_URL}/api/stock/secure-action?token=${approveToken}`;

      const rejectLink =
        `${process.env.APP_BASE_URL}/api/stock/secure-action?token=${rejectToken}`;

      const html = `

      <h2>Stock Approval Required</h2>

      <p><b>Product:</b> ${variant.product.name}</p>
      <p><b>Brand:</b> ${variant.product.brand.brandCode}</p>
      <p><b>Size:</b> ${variant.size}</p>
      <p><b>Color:</b> ${variant.color}</p>
      <p><b>Quantity:</b> ${quantity}</p>

      <br/>

      <a href="${approveLink}"
      style="padding:10px 15px;background:green;color:white;text-decoration:none;">
      Approve</a>

      <a href="${rejectLink}"
      style="padding:10px 15px;background:red;color:white;text-decoration:none;margin-left:10px;">
      Reject</a>

      `;

      await sendEmail(
        process.env.OWNER_EMAIL,
        "Stock Approval Required",
        html
      );

    }

    res.status(201).json({

      message: autoApprove
        ? "Stock created and auto approved"
        : "Stock created and pending approval",

      movement

    });

  }

  catch (err) {

    console.error(err);

    res.status(500).json({
      message: "Stock creation failed"
    });

  }

};


/*
====================================================
APPROVE STOCK ENTRY
====================================================
*/

export const approveStockEntry = async (req, res) => {

  try {

    const { movementId } = req.body;

    const result = await prisma.$transaction(async (tx) => {

      const movement = await tx.stockMovement.findUnique({

        where: { id: movementId }

      });

      if (!movement || movement.status !== "PENDING") {

        throw new Error("Invalid or processed movement");

      }

      await tx.branchStock.upsert({

        where: {

          branchId_variantId: {
            branchId: movement.branchId,
            variantId: movement.variantId
          }

        },

        update: {

          stockQty: { increment: movement.quantity }

        },

        create: {

          branchId: movement.branchId,
          variantId: movement.variantId,
          stockQty: movement.quantity

        }

      });

      return tx.stockMovement.update({

        where: { id: movementId },

        data: {

          status: "APPROVED",
          approvedBy: req.user.id,
          approvalAt: new Date()

        }

      });

    });

    res.json(result);

  }

  catch (err) {

    res.status(400).json({
      message: err.message
    });

  }

};


/*
====================================================
PENDING APPROVAL LIST
====================================================
*/

export const getPendingStock = async (req, res) => {

  const pending = await prisma.stockMovement.findMany({

    where: { status: "PENDING" },

    include: {

      variant: {
        include: {
          product: true
        }
      }

    },

    orderBy: {
      createdAt: "desc"
    }

  });

  res.json(pending);

};


/*
====================================================
STOCK LEDGER
====================================================
*/

export const getStockLedger = async (req, res) => {

  const { variantId, fromDate, toDate } = req.query;

  const ledger = await prisma.stockMovement.findMany({

    where: {

      variantId,

      createdAt: {
        gte: new Date(fromDate),
        lte: new Date(toDate)
      }

    },

    include: {

      variant: {
        include: {
          product: true
        }
      }

    },

    orderBy: {
      createdAt: "desc"
    }

  });

  res.json(ledger);

};