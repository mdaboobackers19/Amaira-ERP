import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const createReturn = async (req, res) => {
  try {
    const { saleId, items, reason } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: "No return items provided" });
    }

    const result = await prisma.$transaction(async (tx) => {

      const sale = await tx.sale.findUnique({
        where: { id: saleId },
        include: { items: true },
      });

      if (!sale) {
        throw new Error("Sale not found");
      }

      let refundAmount = 0;
      const returnItemsData = [];

      for (let item of items) {

        const saleItem = sale.items.find(
          si => si.id === item.saleItemId
        );

        if (!saleItem) {
          throw new Error("Invalid sale item");
        }

        const availableToReturn =
          saleItem.quantity - saleItem.returnedQty;

        if (item.quantity > availableToReturn) {
          throw new Error("Return quantity exceeds sold quantity");
        }

        // Calculate refund
        const unitPrice =
          saleItem.finalAmount / saleItem.quantity;

        refundAmount += unitPrice * item.quantity;

        returnItemsData.push({
          saleItemId: saleItem.id,
          quantity: item.quantity,
        });

        // Update returnedQty
        await tx.saleItem.update({
          where: { id: saleItem.id },
          data: {
            returnedQty: {
              increment: item.quantity,
            },
          },
        });

        // Increase stock
		// Updated the Branch Logic
		
        await tx.branchStock.upsert({
		  where: {
		  	branchId_variantId: {
		  	branchId: req.branchId,
		  	variantId: saleItem.variantId,
		  	},
		  },
		  update: {
		  	stockQty: { increment: item.quantity },
		  },
		  create: {
		  	branchId: req.branchId,
		  	variantId: saleItem.variantId,
		  	stockQty: item.quantity,
		  },
		});
	   
	   }

      // Create Return record
      const returnRecord = await tx.return.create({
        data: {
          saleId,
          refundAmount,
          reason,
          items: {
            create: returnItemsData,
          },
        },
        include: { items: true },
      });

      return returnRecord;
    });

    res.status(201).json({
      message: "Return processed successfully",
      return: result,
    });

  } catch (error) {
    res.status(400).json({
      message: error.message || "Return failed",
    });
  }
};