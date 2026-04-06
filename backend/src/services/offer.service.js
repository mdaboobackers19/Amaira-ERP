// ✅ NEW: backend/src/services/offer.service.js
// Auto-applies the best active offer to a cart
// Priority: VARIANT_LEVEL > PRODUCT_LEVEL > CATEGORY_LEVEL > BILL_LEVEL
// Returns: { appliedOffer, discountAmount, finalAmount }

import prisma from "../lib/prisma.js";

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ── Fetch all active offers valid right now ─────────────── */
const getActiveOffers = async () => {
  const now = new Date();
  return prisma.offer.findMany({
    where: {
      isActive:  true,
      startDate: { lte: now },
      endDate:   { gte: now },
    },
  });
};

/* ── Calculate discount amount from an offer + base amount ─ */
const calcDiscount = (offer, baseAmount) => {
  if (!offer) return 0;
  if (offer.discountType === "PERCENTAGE") {
    return round2((baseAmount * offer.value) / 100);
  }
  return round2(Math.min(offer.value, baseAmount)); // flat, capped at base
};

/* ══════════════════════════════════════════════════════════
   MAIN: Find and apply best offer to an item list
   
   items = [{ variantId, productId, categoryId, finalAmount, quantity }]
   Returns applied offer details per item + bill-level offer
══════════════════════════════════════════════════════════ */
export const applyBestOffers = async (items) => {
  const offers = await getActiveOffers();
  if (!offers.length) return { lineOffers: [], billOffer: null, totalOfferDiscount: 0 };

  const billLevelOffer     = offers.filter(o => o.type === "BILL_LEVEL").sort((a, b) => b.value - a.value)[0] || null;
  const productLevelOffers = offers.filter(o => o.type === "PRODUCT_LEVEL");
  const categoryLevelOffers= offers.filter(o => o.type === "CATEGORY_LEVEL");
  const variantLevelOffers = offers.filter(o => o.type === "VARIANT_LEVEL");

  let totalOfferDiscount = 0;
  const lineOffers = [];

  for (const item of items) {
    // Priority: VARIANT > PRODUCT > CATEGORY > (bill handled separately)
    const variantOffer   = variantLevelOffers.find(o => o.variantId   === item.variantId);
    const productOffer   = productLevelOffers.find(o => o.productId   === item.productId);
    const categoryOffer  = categoryLevelOffers.find(o => o.categoryId === item.categoryId);

    const bestLineOffer  = variantOffer || productOffer || categoryOffer || null;
    const lineDiscount   = calcDiscount(bestLineOffer, item.finalAmount);

    totalOfferDiscount  += lineDiscount;

    lineOffers.push({
      variantId:      item.variantId,
      appliedOffer:   bestLineOffer,
      offerName:      bestLineOffer?.name || null,
      discountAmount: lineDiscount,
      originalAmount: item.finalAmount,
      finalAmount:    round2(item.finalAmount - lineDiscount),
    });
  }

  // Bill-level offer applied on top (after line discounts)
  const billSubtotal    = lineOffers.reduce((s, l) => s + l.finalAmount, 0);
  const billDiscount    = calcDiscount(billLevelOffer, billSubtotal);
  totalOfferDiscount   += billDiscount;

  return {
    lineOffers,
    billOffer: billLevelOffer
      ? { offer: billLevelOffer, discountAmount: billDiscount }
      : null,
    totalOfferDiscount: round2(totalOfferDiscount),
    billSubtotalAfterLineOffers: round2(billSubtotal),
    grandTotalAfterAllOffers:    round2(billSubtotal - billDiscount),
  };
};

/* ── GET /offers/active — public endpoint for NewSalePage ── */
export const getActiveOffersForSale = async (req, res) => {
  try {
    const offers = await getActiveOffers();
    return res.json(offers);
  } catch (err) {
    console.error("getActiveOffersForSale:", err);
    return res.status(500).json({ message: "Failed to load offers" });
  }
};
