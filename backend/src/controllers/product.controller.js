// ✅ product.controller.js — Full CRUD with constraint-safe delete
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* ─── CREATE ─── */
export const createProduct = async (req, res) => {
  try {
    const { name, brandId, categoryId, hsnCode, gstPercent } = req.body;
    if (!name || !brandId || !categoryId)
      return res.status(400).json({ message: "name, brandId and categoryId are required" });

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) return res.status(404).json({ message: "Category not found" });
    if (category.level !== 3)
      return res.status(400).json({ message: "Product must be linked to a Level 3 (Product Type) category" });

    const product = await prisma.product.create({
      data: { name, brandId, categoryId, hsnCode: hsnCode || null, gstPercent: gstPercent != null ? parseFloat(gstPercent) : null },
      include: { brand: true, category: true },
    });
    return res.status(201).json({ message: "Product created", product });
  } catch (err) { console.error(err); return res.status(500).json({ message: "Server error" }); }
};

/* ─── GET ALL ─── */
export const getProducts = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      include: { brand: true, category: true, _count: { select: { variants: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(products);
  } catch (err) { return res.status(500).json({ message: "Server error" }); }
};

/* ─── UPDATE ─── */
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, brandId, categoryId, hsnCode, gstPercent } = req.body;
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return res.status(404).json({ message: "Product not found" });
    if (categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: categoryId } });
      if (!cat || cat.level !== 3) return res.status(400).json({ message: "Must use a Level 3 category" });
    }
    const updated = await prisma.product.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(brandId !== undefined && { brandId }),
        ...(categoryId !== undefined && { categoryId }),
        ...(hsnCode !== undefined && { hsnCode: hsnCode || null }),
        ...(gstPercent !== undefined && { gstPercent: gstPercent != null ? parseFloat(gstPercent) : null }),
      },
      include: { brand: true, category: true },
    });
    return res.json({ message: "Product updated", product: updated });
  } catch (err) { return res.status(500).json({ message: "Server error" }); }
};

/* ─── DELETE (constraint-safe) ─── */
export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return res.status(404).json({ message: "Product not found" });
    const variantCount = await prisma.productVariant.count({ where: { productId: id } });
    if (variantCount > 0)
      return res.status(400).json({ message: `Cannot delete: ${variantCount} variant(s) exist. Delete them first.`, variantCount });
    await prisma.product.delete({ where: { id } });
    return res.json({ message: "Product deleted" });
  } catch (err) { return res.status(500).json({ message: "Server error" }); }
};

/* ─── BULK DELETE ─── */
export const bulkDeleteProducts = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids?.length) return res.status(400).json({ message: "No ids provided" });
    const withVariants = await prisma.productVariant.count({ where: { productId: { in: ids } } });
    if (withVariants > 0)
      return res.status(400).json({ message: `${withVariants} variant(s) exist under selected products. Delete variants first.` });
    const result = await prisma.product.deleteMany({ where: { id: { in: ids } } });
    return res.json({ message: `${result.count} product(s) deleted` });
  } catch (err) { return res.status(500).json({ message: "Server error" }); }
};
