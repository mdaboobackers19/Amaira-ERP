// ✅ FIX: offer.controller.js — Aligned with actual Prisma Offer schema
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* =========================================
   CREATE OFFER
   Schema fields: name, description, type, discountType, value,
                  startDate, endDate, productId, categoryId, variantId
========================================= */
export const createOffer = async (req, res) => {
  try {
    const {
      name,
      description,
      type,           // BILL_LEVEL | PRODUCT_LEVEL | CATEGORY_LEVEL | VARIANT_LEVEL
      discountType,   // PERCENTAGE | FLAT
      value,
      startDate,
      endDate,
      productId,
      categoryId,
      variantId,
    } = req.body;

    // Validate required fields
    if (!name || !type || !discountType || value == null || !startDate || !endDate) {
      return res.status(400).json({
        message: "Required: name, type, discountType, value, startDate, endDate",
      });
    }

    const validTypes = ["BILL_LEVEL", "PRODUCT_LEVEL", "CATEGORY_LEVEL", "VARIANT_LEVEL"];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ message: `type must be one of: ${validTypes.join(", ")}` });
    }

    // Ensure target matches type
    if (type === "PRODUCT_LEVEL" && !productId)   return res.status(400).json({ message: "productId required for PRODUCT_LEVEL" });
    if (type === "CATEGORY_LEVEL" && !categoryId) return res.status(400).json({ message: "categoryId required for CATEGORY_LEVEL" });
    if (type === "VARIANT_LEVEL" && !variantId)   return res.status(400).json({ message: "variantId required for VARIANT_LEVEL" });

    const offer = await prisma.offer.create({
      data: {
        name,
        description: description || null,
        type,
        discountType,
        value: Number(value),
        startDate: new Date(startDate),
        endDate:   new Date(endDate),
        productId:  productId  || null,
        categoryId: categoryId || null,
        variantId:  variantId  || null,
        isActive: true,
      },
    });

    return res.status(201).json({ message: "Offer created successfully", offer });
  } catch (error) {
    console.error("createOffer error:", error);
    return res.status(500).json({ message: "Server error creating offer" });
  }
};

/* =========================================
   GET ALL OFFERS (with performance data)
========================================= */
export const getOffers = async (req, res) => {
  try {
    const offers = await prisma.offer.findMany({
      include: {
        product:  { select: { name: true } },
        category: { select: { name: true } },
        variant:  { select: { barcode: true, size: true, color: true } },
        saleItems: {
          include: { sale: { select: { saleDate: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const result = offers.map((o) => {
      const usageCount  = o.saleItems.length;
      const totalRevenue = o.saleItems.reduce((s, si) => s + si.finalAmount, 0);
      return {
        id:           o.id,
        name:         o.name,
        description:  o.description,
        type:         o.type,
        discountType: o.discountType,
        value:        o.value,
        startDate:    o.startDate,
        endDate:      o.endDate,
        isActive:     o.isActive,
        target:       o.product?.name || o.category?.name || o.variant?.barcode || "All",
        usageCount,
        totalRevenue,
      };
    });

    return res.json(result);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch offers" });
  }
};

/* =========================================
   TOGGLE OFFER ACTIVE STATUS
========================================= */
export const toggleOffer = async (req, res) => {
  try {
    const { id } = req.params;
    const offer = await prisma.offer.findUnique({ where: { id } });
    if (!offer) return res.status(404).json({ message: "Offer not found" });

    const updated = await prisma.offer.update({
      where: { id },
      data: { isActive: !offer.isActive },
    });

    return res.json({ message: `Offer ${updated.isActive ? "activated" : "deactivated"}`, offer: updated });
  } catch (error) {
    return res.status(500).json({ message: "Failed to toggle offer" });
  }
};

/* =========================================
   DELETE OFFER
========================================= */
export const deleteOffer = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.offer.delete({ where: { id } });
    return res.json({ message: "Offer deleted" });
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete offer" });
  }
};

/* =========================================
   CAMPAIGN PERFORMANCE (date range)
========================================= */
export const getCampaignPerformance = async (req, res) => {
  try {
    const { from, to } = req.query;
    const startDate = from ? new Date(from) : new Date(new Date().getFullYear(), 0, 1);
    const endDate   = to   ? new Date(to)   : new Date();

    const offers = await prisma.offer.findMany({
      include: {
        saleItems: {
          where: {
            sale: { saleDate: { gte: startDate, lte: endDate } },
          },
          include: { variant: true },
        },
      },
    });

    const performance = offers.map((offer) => {
      let revenue = 0, discountGiven = 0, cost = 0;
      for (const item of offer.saleItems) {
        revenue       += item.finalAmount;
        discountGiven += item.itemDiscount * item.quantity;
        cost          += (item.variant?.costPrice ?? 0) * item.quantity;
      }
      return {
        offerName:    offer.name,
        type:         offer.type,
        discountType: offer.discountType,
        value:        offer.value,
        usageCount:   offer.saleItems.length,
        revenue,
        discountGiven,
        profit: revenue - cost,
      };
    });

    return res.json({ from, to, performance });
  } catch (error) {
    return res.status(500).json({ message: "Server error" });
  }
};
