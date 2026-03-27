import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Create Category
export const createCategory = async (req, res) => {
  try {
    const { name, parentId, level } = req.body;

    const existing = await prisma.category.findFirst({
      where: { name, parentId: parentId || null },
    });

    if (existing) {
      return res.status(400).json({ message: "Category already exists" });
    }

    const category = await prisma.category.create({
      data: {
        name,
        parentId: parentId || null,
        level,
      },
    });

    res.status(201).json({
      message: "Category created successfully",
      category,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get All Categories
export const getCategories = async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      include: { parent: true },
      orderBy: { level: "asc" },
    });

    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

// Get Only Product Types (Level 3)
export const getProductTypes = async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      where: { level: 3 },
      include: { parent: true },
      orderBy: { name: "asc" },
    });

    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};