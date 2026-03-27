export const createTransfer = async (req, res) => {
  try {

    const { toBranchId, items } = req.body;
    const fromBranchId = req.branchId;

    if (fromBranchId === toBranchId)
      return res.status(400).json({
        message: "Cannot transfer to same branch",
      });

// Create Transfer Request

    const transfer = await prisma.stockTransfer.create({
      data: {
        fromBranchId,
        toBranchId,
        createdBy: req.user.id,
        items: {
          create: items.map(i => ({
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        },
      },
      include: { items: true },
    });

    res.status(201).json({
      message: "Transfer created",
      transfer,
    });

  } catch (error) {
    res.status(500).json({
      message: "Transfer failed",
    });
  }
};

//Approve Transfer (Atomic)


export const approveTransfer = async (req, res) => {
  try {

    const { transferId } = req.body;

    const result = await prisma.$transaction(async (tx) => {

      const transfer = await tx.stockTransfer.findUnique({
        where: { id: transferId },
        include: { items: true },
      });

      if (!transfer || transfer.status !== "PENDING")
        throw new Error("Invalid transfer");

      for (const item of transfer.items) {

        const fromStock = await tx.branchStock.findUnique({
          where: {
            branchId_variantId: {
              branchId: transfer.fromBranchId,
              variantId: item.variantId,
            },
          },
        });

        if (!fromStock || fromStock.stockQty < item.quantity)
          throw new Error("Insufficient stock in source branch");

        // Deduct from source
        await tx.branchStock.update({
          where: {
            branchId_variantId: {
              branchId: transfer.fromBranchId,
              variantId: item.variantId,
            },
          },
          data: {
            stockQty: { decrement: item.quantity },
          },
        });

        // Add to destination
        await tx.branchStock.upsert({
          where: {
            branchId_variantId: {
              branchId: transfer.toBranchId,
              variantId: item.variantId,
            },
          },
          update: {
            stockQty: { increment: item.quantity },
          },
          create: {
            branchId: transfer.toBranchId,
            variantId: item.variantId,
            stockQty: item.quantity,
          },
        });
      }

      await tx.stockTransfer.update({
        where: { id: transferId },
        data: {
          status: "APPROVED",
          approvedBy: req.user.id,
          approvalAt: new Date(),
        },
      });

      return transfer;
    });

    res.json({
      message: "Transfer approved",
      result,
    });

  } catch (error) {
    res.status(400).json({
      message: error.message,
    });
  }
};