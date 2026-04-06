// ✅ FIXED: variant.controller.js — Full CRUD + branch stock per variant
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* ─── CREATE ─── */
export const createVariant = async (req, res) => {
  try {
    const { productId, size, color, costPrice, sellingPrice, barcode: manualBarcode } = req.body;

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { brand: true },
    });
    if (!product) return res.status(404).json({ message: "Product not found" });

    let barcode = manualBarcode?.trim();
    if (!barcode) {
      const brandCode    = product.brand.brandCode;
      const year         = new Date().getFullYear().toString().slice(-2);
      const variantCount = await prisma.productVariant.count({
        where: { product: { brandId: product.brandId }, barcode: { startsWith: `A-${brandCode}-${year}` } },
      });
      barcode = `A-${brandCode}-${year}${String(variantCount + 1).padStart(4, "0")}`;
    }

    const existing = await prisma.productVariant.findUnique({ where: { barcode } });
    if (existing) return res.status(400).json({ message: `Barcode "${barcode}" already in use` });

    const variant = await prisma.productVariant.create({
      data: {
        productId,
        size,
        color,
        costPrice:    parseFloat(costPrice || 0),
        sellingPrice: parseFloat(sellingPrice),
        barcode,
      },
      include: { product: { include: { brand: true, category: true } } },
    });

    return res.status(201).json({ message: "Variant created", variant });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET ALL (with branch stocks) ─── */
export const getVariants = async (req, res) => {
  try {
    const variants = await prisma.productVariant.findMany({
      include: {
        product:      { include: { brand: true, category: true } },
        branchStocks: { include: { branch: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(variants);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET BRANCH STOCK FOR ONE VARIANT ─── */
export const getVariantBranchStock = async (req, res) => {
  try {
    const { id } = req.params;
    const stocks = await prisma.branchStock.findMany({
      where:   { variantId: id },
      include: { branch: true },
    });
    return res.json(stocks);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET BY BARCODE (branch-aware POS) ─── */
export const getVariantByBarcode = async (req, res) => {
  try {
    const { barcode } = req.params;
    if (!barcode)      return res.status(400).json({ message: "Barcode required" });
    if (!req.branchId) return res.status(400).json({ message: "Branch not selected" });

    const variant = await prisma.productVariant.findFirst({
      where:   { barcode },
      include: { product: { include: { brand: true, category: true } } },
    });
    if (!variant) return res.status(404).json({ message: "Product not found for this barcode" });

    const branchStock = await prisma.branchStock.findFirst({
      where: { branchId: req.branchId, variantId: variant.id },
    });

    return res.json({
      id:           variant.id,
      barcode:      variant.barcode,
      productName:  variant.product.name,
      productId:    variant.productId,
      brand:        variant.product.brand.brandCode,
      category:     variant.product.category.name,
      hsnCode:      variant.product.hsnCode,
      gstPercent:   variant.product.gstPercent,
      size:         variant.size,
      color:        variant.color,
      costPrice:    variant.costPrice,
      sellingPrice: variant.sellingPrice,
      stockQty:     branchStock?.stockQty ?? 0,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── SEARCH ─── */
export const searchVariants = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ message: "Search query required" });

    const variants = await prisma.productVariant.findMany({
      where: {
        OR: [
          { barcode:  { contains: q, mode: "insensitive" } },
          { product:  { name:  { contains: q, mode: "insensitive" } } },
          { product:  { brand: { name: { contains: q, mode: "insensitive" } } } },
          { size:     { contains: q, mode: "insensitive" } },
          { color:    { contains: q, mode: "insensitive" } },
        ],
      },
      include: {
        product:      { include: { brand: true, category: true } },
        branchStocks: { include: { branch: true } },
      },
      take: 20,
    });

    return res.json(variants);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── UPDATE ─── */
export const updateVariant = async (req, res) => {
  try {
    const { id } = req.params;
    const { size, color, costPrice, sellingPrice, productId } = req.body;

    const v = await prisma.productVariant.findUnique({ where: { id } });
    if (!v) return res.status(404).json({ message: "Variant not found" });

    const updated = await prisma.productVariant.update({
      where: { id },
      data: {
        ...(size         && { size }),
        ...(color        && { color }),
        ...(costPrice    != null && { costPrice:    parseFloat(costPrice) }),
        ...(sellingPrice != null && { sellingPrice: parseFloat(sellingPrice) }),
        ...(productId    && { productId }),
      },
      include: { product: { include: { brand: true, category: true } } },
    });

    return res.json({ message: "Variant updated", variant: updated });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── DELETE (constraint-safe) ─── */
export const deleteVariant = async (req, res) => {
  try {
    const { id } = req.params;
    const v = await prisma.productVariant.findUnique({ where: { id } });
    if (!v) return res.status(404).json({ message: "Variant not found" });

    const saleCount = await prisma.saleItem.count({ where: { variantId: id } });
    if (saleCount > 0) {
      return res.status(400).json({
        message: `Cannot delete: ${saleCount} sale record(s) exist for this variant.`,
      });
    }

    await prisma.branchStock.deleteMany({ where: { variantId: id } });
    await prisma.productVariant.delete({ where: { id } });
    return res.json({ message: "Variant deleted" });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── BULK DELETE ─── */
export const bulkDeleteVariants = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids?.length) return res.status(400).json({ message: "No ids provided" });

    const saleCount = await prisma.saleItem.count({ where: { variantId: { in: ids } } });
    if (saleCount > 0) {
      return res.status(400).json({
        message: `${saleCount} sale record(s) exist for selected variants. Cannot delete.`,
      });
    }

    await prisma.branchStock.deleteMany({ where: { variantId: { in: ids } } });
    const result = await prisma.productVariant.deleteMany({ where: { id: { in: ids } } });
    return res.json({ message: `${result.count} variant(s) deleted` });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};
