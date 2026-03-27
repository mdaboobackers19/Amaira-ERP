import prisma from "@/lib/prisma.js";

/*
=====================================================
GET STOCK BY BRANCH
=====================================================
*/

export const fetchBranchStock = async (branchId) => {

  const stock = await prisma.branchStock.findMany({

    where: {
      branchId
    },

    include: {
      variant: {
        include: {
          product: true
        }
      }
    }

  });

  return stock.map((s) => ({

    id: s.id,
    variantId: s.variantId,

    productName: s.variant.product.name,
    barcode: s.variant.barcode,

    size: s.variant.size,
    color: s.variant.color,

    quantity: s.stockQty

  }));

};



/*
=====================================================
ADJUST STOCK
=====================================================
*/

export const adjustStock = async ({ branchId, variantId, quantity, userId }) => {

  const qty = Number(quantity);

  return prisma.$transaction(async (tx) => {

    const updatedStock = await tx.branchStock.upsert({

      where: {
        branchId_variantId: {
          branchId,
          variantId
        }
      },

      update: {
        stockQty: {
          increment: qty
        }
      },

      create: {
        branchId,
        variantId,
        stockQty: qty
      }

    });

    await tx.stockMovement.create({

      data: {

        branchId,
        variantId,

        type: "ADJUST",
        quantity: qty,

        status: "APPROVED",

        createdBy: userId,
        approvedBy: userId,
        approvalAt: new Date()

      }

    });

    return updatedStock;

  });

};



/*
=====================================================
SEARCH PRODUCTS FOR INVENTORY
=====================================================
*/

export const searchProducts = async (query) => {

  return prisma.productVariant.findMany({

    where: {

      OR: [

        {
          barcode: {
            contains: query
          }
        },

        {
          product: {
            name: {
              contains: query,
              mode: "insensitive"
            }
          }
        }

      ]

    },

    include: {
      product: true
    },

    take: 20

  });

};