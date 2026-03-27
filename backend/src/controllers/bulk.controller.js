import csv from "csv-parser";
import { PrismaClient } from "@prisma/client";
import stream from "stream";

const prisma = new PrismaClient();

export const bulkUploadProducts = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "No file uploaded",
      });
    }

    const results = [];

    // Convert buffer to readable stream
    const readable = new stream.Readable();
    readable._read = () => {};
    readable.push(req.file.buffer);
    readable.push(null);

    readable
      .pipe(csv())
      .on("data", (data) => results.push(data))
      .on("end", async () => {
        try {
          for (let row of results) {
            const brand = await prisma.brand.findUnique({
              where: { brandCode: row.brandCode },
            });

            const category = await prisma.category.findFirst({
              where: { name: row.categoryName, level: 3 },
            });

            if (!brand || !category) continue;

            let product = await prisma.product.findFirst({
              where: { name: row.productName },
            });

            if (!product) {
              product = await prisma.product.create({
                data: {
                  name: row.productName,
                  brandId: brand.id,
                  categoryId: category.id,
                },
              });
            }

            await prisma.productVariant.create({
              data: {
                productId: product.id,
                size: row.size,
                color: row.color,
                costPrice: parseFloat(row.costPrice),
                sellingPrice: parseFloat(row.sellingPrice),
                barcode: `TEMP-${Date.now()}`, // Your barcode logic apply here
              },
            });
          }

          res.json({ message: "Bulk upload completed" });
        } catch (err) {
          console.error(err);
          res.status(500).json({ message: "Bulk upload failed" });
        }
      });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};