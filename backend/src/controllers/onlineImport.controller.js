import { PrismaClient } from "@prisma/client";
import { parseCSV } from "../services/csvParser.service.js";
import { mapAmazonIndia } from "../services/platformMapper.service.js";
import { onlineImportSchema } from "../validators/onlineImport.validator.js";

const prisma = new PrismaClient();

export const importOnlineOrders = async (req, res) => {
  try {

    const parsed = onlineImportSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid input",
        errors: parsed.error.format(),
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "CSV file required",
      });
    }

    const { platform, branchId } = parsed.data;

    const records = parseCSV(req.file.buffer);

    let createdCount = 0;
    let skippedCount = 0;

    for (const row of records) {

      let mapped;

      if (platform === "AMAZON_IN") {
        mapped = mapAmazonIndia(row);
      } else {
        continue; // other platforms later
      }

      // Prevent duplicate import
      const existing = await prisma.sale.findFirst({
        where: {
          platformOrderId: mapped.platformOrderId,
        },
      });

      if (existing) {
        skippedCount++;
        continue;
      }

      // Find variant by barcode (SKU)
      const variant = await prisma.productVariant.findFirst({
        where: {
          barcode: mapped.sku,
        },
      });

      if (!variant) {
        skippedCount++;
        continue;
      }

      // Check branch stock
      const branchStock = await prisma.branchStock.findUnique({
        where: {
          branchId_variantId: {
            branchId,
            variantId: variant.id,
          },
        },
      });

      if (!branchStock || branchStock.stockQty < mapped.quantity) {
        skippedCount++;
        continue;
      }

      // Create sale
      await prisma.$transaction(async (tx) => {

        await tx.sale.create({
          data: {
            branchId,
            saleType: "ONLINE",
            customerName: mapped.customerName,
            mobileNumber: mapped.mobileNumber,
            subTotal: mapped.totalAmount,
            totalAmount: mapped.totalAmount,
            platform,
            platformOrderId: mapped.platformOrderId,
            items: {
              create: [
                {
                  variantId: variant.id,
                  quantity: mapped.quantity,
                  price: mapped.totalAmount,
                  gstPercent: 0,
                  gstAmount: 0,
                  finalAmount: mapped.totalAmount,
                },
              ],
            },
          },
        });

        await tx.branchStock.update({
          where: {
            branchId_variantId: {
              branchId,
              variantId: variant.id,
            },
          },
          data: {
            stockQty: { decrement: mapped.quantity },
          },
        });

      });

      createdCount++;
    }

    res.json({
      message: "Import completed",
      createdCount,
      skippedCount,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Import failed",
    });
  }
};