import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

export const createOffer = async (req, res) => {
  try {
    const {
      name,
      description,
      type,
      discountType,
      value,
      startDate,
      endDate,
      productId,
      categoryId,
    } = req.body;

    const offer = await prisma.offer.create({
      data: {
        name,
        description,
        type,
        discountType,
        value,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        productId,
        categoryId,
      },
    });

    res.status(201).json({
      message: "Offer created successfully",
      offer,
    });

  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};
export const getCampaignPerformance = async (req, res) => {
  try {
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({
        message: "Provide from and to dates",
      });
    }

    const startDate = new Date(from);
    const endDate = new Date(to);

    const offers = await prisma.offer.findMany({
      include: {
        SaleItem: true,
      },
    });

    const performance = [];

    for (const offer of offers) {

      const saleItems = await prisma.saleItem.findMany({
        where: {
          offerId: offer.id,
          sale: {
            saleDate: {
              gte: startDate,
              lte: endDate,
            },
          },
        },
        include: {
          variant: true,
        },
      });

      let revenue = 0;
      let discountGiven = 0;
      let cost = 0;

      for (const item of saleItems) {
        revenue += item.finalAmount;
        discountGiven += item.itemDiscount * item.quantity;
        cost += item.variant.costPrice * item.quantity;
      }

      const profit = revenue - cost;

      performance.push({
        offerName: offer.name,
        revenue,
        discountGiven,
        profit,
      });
    }

    res.json({
      from,
      to,
      performance,
    });

  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};