import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Create Brand
export const createBrand = async (req, res) => {
  try {
    const { name, brandCode } = req.body;
	
	if (!name || !brandCode) {
      return res.status(400).json({ message: "Name and brandCode are required" });
    }

    const existing = await prisma.brand.findUnique({
      where: { name },
    });

    if (existing) {
      return res.status(400).json({ message: "Brand already exists" });
    }
	
	const existingByCode = await prisma.brand.findUnique({
      where: { brandCode },
    });

    if (existingByCode) {
      return res.status(400).json({
        message: "Brand Code already exists",
      });
    }

    const brand = await prisma.brand.create({
      data: {
        name,
        brandCode, 
      },
    });

    res.status(201).json({
      message: "Brand created successfully",
      brand,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error!!! or Error creating brand!!!" });
  }
};

// Get All Brands
export const getBrands = async (req, res) => {
  try {
	  console.log("Incoming request body:", req.body);
	  
    const brands = await prisma.brand.findMany({
      orderBy: { createdAt: "desc" },
    });

    res.json(brands);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};