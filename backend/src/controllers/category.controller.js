// ✅ FIX: category.controller.js — Added update, delete (constraint-safe), bulk delete
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/* ─── CREATE ─── */
export const createCategory = async (req, res) => {
  try {
    const { name, parentId, level } = req.body;
    if (!name || !level) return res.status(400).json({ message: "name and level are required" });

    const existing = await prisma.category.findFirst({
      where: { name, parentId: parentId || null },
    });
    if (existing) return res.status(400).json({ message: "Category already exists at this level" });

    const category = await prisma.category.create({
      data: { name, parentId: parentId || null, level: parseInt(level) },
    });
    return res.status(201).json({ message: "Category created", category });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET ALL ─── */
export const getCategories = async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      include: {
        parent: true,
        _count: { select: { products: true, children: true } },
      },
      orderBy: { level: "asc" },
    });
    return res.json(categories);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET PRODUCT TYPES (Level 3) ─── */
export const getProductTypes = async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      where: { level: 3 },
      include: { parent: { include: { parent: true } } },
      orderBy: { name: "asc" },
    });
    return res.json(categories);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── UPDATE ─── */
export const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    const cat = await prisma.category.findUnique({ where: { id } });
    if (!cat) return res.status(404).json({ message: "Category not found" });

    if (name) {
      const dup = await prisma.category.findFirst({
        where: { name, parentId: cat.parentId, NOT: { id } },
      });
      if (dup) return res.status(400).json({ message: "Category name already exists at this level" });
    }

    const updated = await prisma.category.update({
      where: { id },
      data:  { ...(name && { name }) },
    });
    return res.json({ message: "Category updated", category: updated });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── DELETE (constraint-safe) ─── */
export const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const cat = await prisma.category.findUnique({ where: { id } });
    if (!cat) return res.status(404).json({ message: "Category not found" });

    const childCount   = await prisma.category.count({ where: { parentId: id } });
    const productCount = await prisma.product.count({ where: { categoryId: id } });

    if (childCount > 0) {
      return res.status(400).json({
        message: `Cannot delete: ${childCount} sub-categor${childCount > 1 ? "ies" : "y"} exist. Delete them first.`,
      });
    }
    if (productCount > 0) {
      return res.status(400).json({
        message: `Cannot delete: ${productCount} product(s) are linked. Reassign them first.`,
      });
    }

    await prisma.category.delete({ where: { id } });
    return res.json({ message: "Category deleted" });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── BULK DELETE ─── */
export const bulkDeleteCategories = async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids?.length) return res.status(400).json({ message: "No ids provided" });

    const linkedProducts  = await prisma.product.count({ where: { categoryId: { in: ids } } });
    const linkedChildren  = await prisma.category.count({ where: { parentId: { in: ids } } });

    if (linkedProducts > 0 || linkedChildren > 0) {
      return res.status(400).json({
        message: "Some categories have linked products or sub-categories. Reassign before deleting.",
      });
    }

    const result = await prisma.category.deleteMany({ where: { id: { in: ids } } });
    return res.json({ message: `${result.count} categor${result.count > 1 ? "ies" : "y"} deleted` });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};
