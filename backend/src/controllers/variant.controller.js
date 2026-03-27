import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const createVariant = async (req, res) => {
  try {
    const { productId, size, color, costPrice, sellingPrice } = req.body;

    // Get product with brand
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { brand: true },
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const brandCode = product.brand.brandCode;
    const year = new Date().getFullYear().toString().slice(-2);

    // Count variants for same brand and same year
    const variantCount = await prisma.productVariant.count({
      where: {
        product: {
          brandId: product.brandId,
        },
        barcode: {
          startsWith: `A-${brandCode}-${year}`,
        },
      },
    });

    const nextSequence = String(variantCount + 1).padStart(4, "0");

    const barcode = `A-${brandCode}-${year}${nextSequence}`;

    const variant = await prisma.productVariant.create({
      data: {
        productId,
        size,
        color,
        costPrice: parseFloat(costPrice),
        sellingPrice: parseFloat(sellingPrice),
        barcode,
      },
    });

    res.status(201).json({
      message: "Variant created successfully",
      variant,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
export const getVariants = async (req, res) => {
  try {
    const variants = await prisma.productVariant.findMany({
      include: {
        product: {
          include: {
            brand: true,
            category: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json(variants);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};
export const getVariantByBarcode = async (req, res) => {
  try {
    const { barcode } = req.params;

    if (!barcode) {
      return res.status(400).json({ message: "Barcode required" });
    }

    if (!req.branchId) {
      return res.status(400).json({ message: "Branch not selected" });
    }

    const variant = await prisma.productVariant.findFirst({
      where: { barcode },
      include: {
        product: {
          include: {
            brand: true,
            category: true,
          },
        },
      },
    });

    if (!variant) {
      return res.status(404).json({
        message: "Product not found for this barcode",
      });
    }

    const branchStock = await prisma.branchStock.findFirst({
      where: {
        branchId: req.branchId,
        variantId: variant.id,
      },
    });

    res.json({
      id: variant.id,
      barcode: variant.barcode,
      productName: variant.product.name,
      brand: variant.product.brand.brandCode,
      category: variant.product.category.name,
      size: variant.size,
      color: variant.color,
      sellingPrice: variant.sellingPrice,
      stockQty: branchStock?.stockQty || 0,
    });

  } catch (error) {
    console.error("Barcode error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const searchVariants = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query required" });
    }

    const variants = await prisma.productVariant.findMany({
      where: {
        OR: [
          { barcode: { contains: q, mode: "insensitive" } },
          {
            product: {
              name: { contains: q, mode: "insensitive" },
            },
          },
          {
            product: {
              brand: {
                brandCode: { contains: q, mode: "insensitive" },
              },
            },
          },
        ],
      },
      include: {
        product: {
          include: {
            brand: true,
            category: true,
          },
        },
      },
      take: 10, // 🔥 limit for performance
    });

    res.json(variants);
  } catch (error) {
    console.error("Search error:", error);
    res.status(500).json({ message: "Server error" });
  }
};