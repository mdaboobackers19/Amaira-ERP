export const createProduct = async (req, res) => {
  try {
    const { name, brandId, categoryId } = req.body;

    // Validate category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    // Ensure only Level 3 (Product Type) allowed
    if (category.level !== 3) {
      return res.status(400).json({
        message: "Product must be linked to Product Type (Level 3 category)",
      });
    }

    const product = await prisma.product.create({
      data: {
        name,
        brandId,
        categoryId,
      },
    });

    res.status(201).json({
      message: "Product created successfully",
      product,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};