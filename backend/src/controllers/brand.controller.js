// ✅ FIX: brand.controller.js — Added delete (with constraint check) and update
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* ─── CREATE ─── */
export const createBrand = async (req, res) => {
  try {
    const { name, brandCode } = req.body;
    if (!name || !brandCode)
      return res.status(400).json({ message: "name and brandCode are required" });

    if (await prisma.brand.findUnique({ where: { name } }))
      return res.status(400).json({ message: "Brand name already exists" });

    if (await prisma.brand.findUnique({ where: { brandCode } }))
      return res.status(400).json({ message: "Brand code already exists" });

    const brand = await prisma.brand.create({ data: { name, brandCode } });
    return res.status(201).json({ message: "Brand created", brand });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET ALL ─── */
export const getBrands = async (req, res) => {
  try {
    const brands = await prisma.brand.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(brands);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── UPDATE ─── */
export const updateBrand = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, brandCode } = req.body;

    const exists = await prisma.brand.findUnique({ where: { id } });
    if (!exists) return res.status(404).json({ message: "Brand not found" });

    // Check unique conflicts (excluding self)
    if (name) {
      const dup = await prisma.brand.findFirst({ where: { name, NOT: { id } } });
      if (dup) return res.status(400).json({ message: "Brand name already taken" });
    }
    if (brandCode) {
      const dup = await prisma.brand.findFirst({ where: { brandCode, NOT: { id } } });
      if (dup) return res.status(400).json({ message: "Brand code already taken" });
    }

    const brand = await prisma.brand.update({
      where: { id },
      data:  { ...(name && { name }), ...(brandCode && { brandCode }) },
    });
    return res.json({ message: "Brand updated", brand });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── DELETE (with constraint check) ─── */
export const deleteBrand = async (req, res) => {
  try {
    const { id } = req.params;

    const brand = await prisma.brand.findUnique({ where: { id } });
    if (!brand) return res.status(404).json({ message: "Brand not found" });

    const productCount = await prisma.product.count({ where: { brandId: id } });
    if (productCount > 0) {
      return res.status(400).json({
        message: `Cannot delete: ${productCount} product(s) are linked to this brand. Reassign them first.`,
        productCount,
      });
    }

    await prisma.brand.delete({ where: { id } });
    return res.json({ message: "Brand deleted successfully" });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── BULK DELETE ─── */
export const bulkDeleteBrands = async (req, res) => {
  try {
    const { ids } = req.body; // string[]
    if (!ids?.length) return res.status(400).json({ message: "No ids provided" });

    // Check all for linked products
    const linked = await prisma.product.findMany({
      where: { brandId: { in: ids } },
      select: { brandId: true },
    });

    if (linked.length > 0) {
      const blockedIds = [...new Set(linked.map((p) => p.brandId))];
      return res.status(400).json({
        message: `${blockedIds.length} brand(s) have linked products. Reassign before deleting.`,
        blockedIds,
      });
    }

    const result = await prisma.brand.deleteMany({ where: { id: { in: ids } } });
    return res.json({ message: `${result.count} brand(s) deleted` });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};
