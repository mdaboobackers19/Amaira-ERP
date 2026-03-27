import { getIO } from "../socket/socket.js";
import { PrismaClient } from "@prisma/client";
import { logAudit } from "../services/audit.service.js";
import { saleSchema } from "../validators/sale.validator.js";

const prisma = new PrismaClient();
const POS_ENABLED = false;

/* =========================================
   GET SALES (Branch Safe)
========================================= */
export const getSales = async (req, res) => {
  try {
    const branchId = req.branchId;

    const sales = await prisma.sale.findMany({
      where: { branchId },
      include: {
        items: true,
        payments: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json(sales);

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to fetch sales",
    });
  }
};

const getBestOffer = async (variant) => {
  const now = new Date()

  const offer = await prisma.offer.findFirst({
    where: {
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
      OR: [
        { variantId: variant.id },
        { productId: variant.productId },
        { categoryId: variant.product.categoryId },
      ],
    },
    orderBy: [
      { variantId: 'desc' },
      { productId: 'desc' },
      { categoryId: 'desc' },
    ],
  })

  return offer
}

/* =========================================
   CREATE SALE (Atomic + Socket Safe)
========================================= */
export const createSale = async (req, res) => {
  let posTransactionId = null;

  try {
    const parsed = saleSchema.safeParse(req.body);
    const branchId = req.branchId;

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.format(),
      });
    }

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
    } = parsed.data;

    let subTotal = 0;
    let totalGST = 0;
    const calculatedItems = [];

    /* ================= VALIDATE ITEMS ================= */

    for (const item of items) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
        include: { product: true },
      });

      if (!variant) throw new Error("Variant not found");

      const branchStock = await prisma.branchStock.findUnique({
        where: {
          branchId_variantId: {
            branchId,
            variantId: item.variantId,
          },
        },
      });

      if (!branchStock || branchStock.stockQty < item.quantity) {
        throw new Error(`Insufficient stock for ${variant.barcode}`);
      }

      const gstPercent =
		variant.product?.gstPercent != null
			? Number(variant.product.gstPercent)
			: 5; // default fallback

      const lineTaxable = variant.sellingPrice * item.quantity;
	  const gstAmount = (lineTaxable * gstPercent) / 100;
	  const lineTotal = lineTaxable + gstAmount;
	  
	  subTotal += lineTaxable;
	  totalGST += gstAmount;
	  
	  calculatedItems.push({
	  variant,
	  quantity: item.quantity,
	  gstPercent,
	  gstAmount,
	  finalAmount: lineTotal, // ✅ FIXED (includes GST)
	  });
    }

    const totalAmount =
      subTotal +
      totalGST -
      billDiscount +
      customCharges +
      deliveryCharges;

    const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);

    if (Math.abs(paidAmount - totalAmount) > 1) {
      return res.status(400).json({
        message: "Payment total mismatch",
      });
    }

    /* ================= TRANSACTION ================= */

    const result = await prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear().toString().slice(-2);

      const seq = await tx.invoiceSequence.upsert({
        where: { id: "INV" },
        update: { value: { increment: 1 }, year },
        create: { id: "INV", year, value: 1 },
      });

      const invoiceNo = `INV-${year}${String(seq.value).padStart(5, "0")}`;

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
          branchId,
          items: {
            create: calculatedItems.map((item) => ({
              variantId: item.variant.id,
              quantity: item.quantity,
              price: item.variant.sellingPrice,
              gstPercent: item.gstPercent,
              gstAmount: item.gstAmount,
              finalAmount: item.finalAmount,
            })),
          },
          payments: { create: payments },
        },
        include: {
          items: true,
          payments: true,
        },
      });

      const io = getIO(); // ✅ Safe usage (after server init)

      for (const item of calculatedItems) {
        const updatedStock = await tx.branchStock.update({
          where: {
            branchId_variantId: {
              branchId,
              variantId: item.variant.id,
            },
          },
          data: {
            stockQty: { decrement: item.quantity },
          },
        });

        // ✅ Emit stock update after DB success
        io.emit("stock:update", {
          variantId: item.variant.id,
          branchId,
          quantity: updatedStock.stockQty,
        });
      }

      return sale;
    });

    /* ================= AUDIT LOG ================= */

    await logAudit({
      user: req.user,
      action: "CREATE",
      entity: "SALE",
      entityId: result.id,
      newData: {
        invoiceNo: result.invoiceNo,
        totalAmount: result.totalAmount,
      },
      branchId: result.branchId,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      message: "Sale completed successfully",
      sale: result,
    });

  } catch (error) {
    if (POS_ENABLED && posTransactionId) {
      await callPOSRefund(posTransactionId);
    }

    console.error(error);

    return res.status(500).json({
      message: error.message || "Sale failed",
    });
  }
};