// ✅ FIXED: gst.service.js
// FIX 1: Return model has NO createdAt field → removed OR/createdAt fallback from prisma.return.findMany()
// FIX 2: purchases variable wrapped in safe try/catch
// FIX 3: Sale query uses OR [saleDate, createdAt] fallback (Sale DOES have createdAt)
// FIX 4: GSTR-1 generation date fallback
// All other logic unchanged.

import prisma from "../lib/prisma.js";

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const formatDate = (d) => {
  const date = d ? new Date(d) : new Date();
  return `${String(date.getDate()).padStart(2, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${date.getFullYear()}`;
};

/* ── Get GST rate ─────────────────────────────────────────── */
export const getGSTRate = async (unitPrice, hsnCode = null) => {
  const now = new Date();
  try {
    const rule = await prisma.gstRule.findFirst({
      where: {
        isActive:      true,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        AND: [
          { OR: [{ minPrice: null }, { minPrice: { lte: unitPrice } }] },
          { OR: [{ maxPrice: null }, { maxPrice: { gte: unitPrice } }] },
          hsnCode ? { OR: [{ hsnCode: null }, { hsnCode }] } : {},
        ],
      },
      orderBy: { priority: "asc" },
    });
    if (rule) return rule.gstPercent;
  } catch { /* GstRule table may not exist yet */ }
  return unitPrice > 2500 ? 18 : 5;
};

/* ── Calculate line item ──────────────────────────────────── */
export const calcLineItem = ({
  unitPrice, quantity, itemDiscount = 0, gstRate, intraState = true,
}) => {
  const priceAfterDiscount = Math.max(0, unitPrice - itemDiscount);
  const taxableValue       = round2(priceAfterDiscount * quantity);
  const gstAmount          = round2((taxableValue * gstRate) / 100);
  const cgst               = intraState ? round2(gstAmount / 2) : 0;
  const sgst               = intraState ? round2(gstAmount / 2) : 0;
  const igst               = intraState ? 0 : gstAmount;
  const finalAmount        = round2(taxableValue + gstAmount);
  return { unitPrice, quantity, itemDiscount, priceAfterDiscount, taxableValue, gstRate, gstAmount, cgst, sgst, igst, finalAmount };
};

/* ── Calculate full bill ──────────────────────────────────── */
export const calcBill = ({ items, billDiscount = 0, customCharges = 0, deliveryCharges = 0, intraState = true }) => {
  const lineItems  = items.map(i => calcLineItem({ ...i, intraState }));
  const subTotal   = round2(lineItems.reduce((s, i) => s + i.taxableValue, 0));
  const totalGST   = round2(lineItems.reduce((s, i) => s + i.gstAmount, 0));
  const totalCGST  = round2(lineItems.reduce((s, i) => s + i.cgst, 0));
  const totalSGST  = round2(lineItems.reduce((s, i) => s + i.sgst, 0));
  const totalIGST  = round2(lineItems.reduce((s, i) => s + i.igst, 0));
  const itemsTotal = round2(lineItems.reduce((s, i) => s + i.finalAmount, 0));
  const totalAmount = round2(Math.max(0, itemsTotal - billDiscount + customCharges + deliveryCharges));
  return { lineItems, subTotal, totalGST, totalCGST, totalSGST, totalIGST, itemsTotal, totalAmount, billDiscount, customCharges, deliveryCharges };
};

/* ── Return refund calculation ────────────────────────────── */
export const calcReturnRefund = (returnItems) => {
  let refundAmount = 0, refundGST = 0, refundTaxable = 0;
  for (const { saleItem, returnQty } of returnItems) {
    const unitFinal   = round2(saleItem.finalAmount  / saleItem.quantity);
    const unitGST     = round2(saleItem.gstAmount    / saleItem.quantity);
    const unitTaxable = round2((saleItem.finalAmount - saleItem.gstAmount) / saleItem.quantity);
    refundAmount  += round2(unitFinal   * returnQty);
    refundGST     += round2(unitGST     * returnQty);
    refundTaxable += round2(unitTaxable * returnQty);
  }
  return { refundAmount: round2(refundAmount), refundGST: round2(refundGST), refundTaxable: round2(refundTaxable) };
};

/* ══════════════════════════════════════════════════════════
   MONTHLY GST LEDGER
   ✅ FIX: Return model has NO createdAt — only returnDate
   ✅ FIX: Sale model has both saleDate and createdAt → OR fallback
══════════════════════════════════════════════════════════ */
export const calcMonthlyGSTLedger = async (month, year) => {
  const startDate = new Date(year, month - 1, 1);
  const endDate   = new Date(year, month, 0, 23, 59, 59);

  // ── Output GST from sales ──
  // Sale has both saleDate and createdAt → use OR fallback
  const sales = await prisma.sale.findMany({
    where: {
      OR: [
        { saleDate:  { gte: startDate, lte: endDate } },
        { createdAt: { gte: startDate, lte: endDate } },
      ],
    },
    include: { items: true },
  });

  let outputGST = 0, outputCGST = 0, outputSGST = 0, outputIGST = 0;
  let b2bOutput = 0, b2cOutput = 0;

  for (const sale of sales) {
    const intraState = (sale.state || "Tamil Nadu").toLowerCase() === "tamil nadu";
    for (const item of sale.items) {
      outputGST += item.gstAmount;
      if (intraState) {
        outputCGST += item.gstAmount / 2;
        outputSGST += item.gstAmount / 2;
      } else {
        outputIGST += item.gstAmount;
      }
      if (sale.gstNumber) b2bOutput += item.finalAmount;
      else                b2cOutput += item.finalAmount;
    }
  }

  // ── Input GST from purchases ── (safe: table may not exist)
  let inputGST = 0;
  try {
    const purchases = await prisma.purchase.findMany({
      where: {
        OR: [
          { purchaseDate: { gte: startDate, lte: endDate } },
          { createdAt:    { gte: startDate, lte: endDate } },
        ],
      },
    });
    for (const p of purchases) {
      inputGST += (p.totalCGST || 0) + (p.totalSGST || 0) + (p.totalIGST || 0);
    }
  } catch { /* Purchase module not yet active */ }

  // ── Returns: reduce output GST ──
  // ✅ CRITICAL FIX: Return model has NO createdAt field.
  //    Only use returnDate (which has @default(now()) so it's always set).
  //    Do NOT add OR createdAt — Prisma will throw "Unknown argument createdAt".
  let returnGST = 0;
  try {
    const returns = await prisma.return.findMany({
      where: {
        returnDate: { gte: startDate, lte: endDate },
      },
      include: {
        items: { include: { saleItem: true } },
      },
    });

    for (const ret of returns) {
      for (const ri of ret.items) {
        if (!ri.saleItem) continue;
        const unitGST  = ri.saleItem.gstAmount / ri.saleItem.quantity;
        returnGST     += round2(unitGST * ri.quantity);
      }
    }
  } catch (err) {
    console.warn("Return GST calculation error:", err.message);
  }

  const netOutputGST = round2(outputGST - returnGST);
  const netGST       = round2(netOutputGST - inputGST);
  const payableGST   = netGST > 0 ? netGST  : 0;
  const carryForward = netGST < 0 ? Math.abs(netGST) : 0;

  return {
    month, year,
    outputGST:    round2(outputGST),
    outputCGST:   round2(outputCGST),
    outputSGST:   round2(outputSGST),
    outputIGST:   round2(outputIGST),
    returnGST:    round2(returnGST),
    netOutputGST,
    inputGST:     round2(inputGST),
    netGST,
    payableGST,
    carryForward,
    b2bRevenue:   round2(b2bOutput),
    b2cRevenue:   round2(b2cOutput),
    totalSales:   sales.length,
    totalPurchases: 0,
  };
};

/* ── GSTR-1 generation ────────────────────────────────────── */
export const generateGSTR1 = async (month, year, gstin) => {
  const startDate = new Date(year, month - 1, 1);
  const endDate   = new Date(year, month, 0, 23, 59, 59);

  const sales = await prisma.sale.findMany({
    where: {
      OR: [
        { saleDate:  { gte: startDate, lte: endDate } },
        { createdAt: { gte: startDate, lte: endDate } },
      ],
    },
    include: { items: true },
    orderBy: { createdAt: "asc" },
  });

  const b2b = sales.filter(s => s.gstNumber).map(s => ({
    ctin: s.gstNumber,
    inv: [{
      inum: s.invoiceNo,
      idt:  formatDate(s.saleDate || s.createdAt),
      val:  s.totalAmount,
      pos:  (s.state || "Tamil Nadu").toLowerCase().includes("tamil") ? "33" : "99",
      rchrg: "N",
      inv_typ: "R",
      itms: s.items.map((item, i) => ({
        num: i + 1,
        itm_det: {
          txval: item.finalAmount - item.gstAmount,
          rt:    item.gstPercent,
          camt:  item.gstAmount / 2,
          samt:  item.gstAmount / 2,
          csamt: 0,
        },
      })),
    }],
  }));

  const b2cLarge = sales.filter(s => !s.gstNumber && s.totalAmount > 250000).map(s => ({
    inum: s.invoiceNo,
    idt:  formatDate(s.saleDate || s.createdAt),
    val:  s.totalAmount,
    pos:  "33",
    typ:  "OE",
    itms: s.items.map((item, i) => ({
      num: i + 1,
      itm_det: {
        txval: item.finalAmount - item.gstAmount,
        rt:    item.gstPercent,
        camt:  item.gstAmount / 2,
        samt:  item.gstAmount / 2,
        csamt: 0,
      },
    })),
  }));

  const rateGroups = {};
  for (const sale of sales.filter(s => !s.gstNumber && s.totalAmount <= 250000)) {
    for (const item of sale.items) {
      const key = `${item.gstPercent}`;
      if (!rateGroups[key]) rateGroups[key] = { txval: 0, camt: 0, samt: 0 };
      rateGroups[key].txval += item.finalAmount - item.gstAmount;
      rateGroups[key].camt  += item.gstAmount / 2;
      rateGroups[key].samt  += item.gstAmount / 2;
    }
  }
  const b2cSmall = Object.entries(rateGroups).map(([rt, vals]) => ({
    typ: "OE", pos: "33", rt: parseFloat(rt),
    txval: round2(vals.txval), camt: round2(vals.camt), samt: round2(vals.samt), csamt: 0,
  }));

  return {
    gstin: gstin || "",
    fp: `${String(month).padStart(2, "0")}${year}`,
    b2b, b2cs: b2cLarge, b2cl: b2cSmall,
  };
};
