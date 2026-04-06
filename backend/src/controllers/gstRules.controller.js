// NEW: gstRules.controller.js
// Dynamic GST Rule Engine (replaces hardcoded rates)
// Prisma model required — see migration SQL in /fixes/migrations/add_gst_rules.sql

import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

// ── Helper: compute GST from rules for a given price ─────────────────────────
export const computeGSTRate = async (pricePerPiece, productTypeId = null, hsnCode = null) => {
  const now = new Date();

  // Find best matching active rule (priority-based)
  const rule = await prisma.gstRule.findFirst({
    where: {
      isActive:    true,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
      AND: [
        // Price range
        { OR: [{ minPrice: null }, { minPrice: { lte: pricePerPiece } }] },
        { OR: [{ maxPrice: null }, { maxPrice: { gte: pricePerPiece } }] },
        // Optional HSN / productType filters
        { OR: [
          { hsnCode: null },
          ...(hsnCode ? [{ hsnCode }] : []),
        ]},
      ],
    },
    orderBy: { priority: "asc" }, // lower number = higher priority
  });

  // Fallback to March 2026 statutory default if no rule matches
  if (!rule) {
    return pricePerPiece > 2500 ? 18 : 5;
  }

  return rule.gstPercent;
};

/* ─── CREATE RULE ─── */
export const createRule = async (req, res) => {
  try {
    const { name, minPrice, maxPrice, gstPercent, hsnCode, effectiveFrom, effectiveTo, priority } = req.body;

    if (gstPercent == null) return res.status(400).json({ message: "gstPercent is required" });

    const rule = await prisma.gstRule.create({
      data: {
        name:          name || `Rule-${gstPercent}%`,
        minPrice:      minPrice != null ? parseFloat(minPrice) : null,
        maxPrice:      maxPrice != null ? parseFloat(maxPrice) : null,
        gstPercent:    parseFloat(gstPercent),
        hsnCode:       hsnCode || null,
        effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(),
        effectiveTo:   effectiveTo   ? new Date(effectiveTo)   : null,
        priority:      priority != null ? parseInt(priority) : 10,
        isActive:      true,
      },
    });

    return res.status(201).json({ message: "GST rule created", rule });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET ALL RULES ─── */
export const getRules = async (req, res) => {
  try {
    const rules = await prisma.gstRule.findMany({ orderBy: { priority: "asc" } });
    return res.json(rules);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── UPDATE RULE ─── */
export const updateRule = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;

    const rule = await prisma.gstRule.update({
      where: { id },
      data: {
        ...(data.name         !== undefined && { name:          data.name }),
        ...(data.minPrice     !== undefined && { minPrice:      data.minPrice != null ? parseFloat(data.minPrice) : null }),
        ...(data.maxPrice     !== undefined && { maxPrice:      data.maxPrice != null ? parseFloat(data.maxPrice) : null }),
        ...(data.gstPercent   !== undefined && { gstPercent:    parseFloat(data.gstPercent) }),
        ...(data.hsnCode      !== undefined && { hsnCode:       data.hsnCode }),
        ...(data.priority     !== undefined && { priority:      parseInt(data.priority) }),
        ...(data.isActive     !== undefined && { isActive:      data.isActive }),
        ...(data.effectiveFrom !== undefined && { effectiveFrom: new Date(data.effectiveFrom) }),
        ...(data.effectiveTo  !== undefined && { effectiveTo:   data.effectiveTo ? new Date(data.effectiveTo) : null }),
      },
    });

    return res.json({ message: "Rule updated", rule });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── DELETE RULE ─── */
export const deleteRule = async (req, res) => {
  try {
    await prisma.gstRule.delete({ where: { id: req.params.id } });
    return res.json({ message: "Rule deleted" });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── SIMULATE (enter price → see applicable rule) ─── */
export const simulateGST = async (req, res) => {
  try {
    const { price, hsnCode } = req.query;
    if (!price) return res.status(400).json({ message: "price is required" });

    const gstPercent = await computeGSTRate(parseFloat(price), null, hsnCode || null);
    const taxable    = parseFloat(price);
    const gstAmount  = (taxable * gstPercent) / 100;
    const cgst       = gstAmount / 2;
    const sgst       = gstAmount / 2;

    return res.json({
      price: taxable,
      gstPercent,
      gstAmount:  parseFloat(gstAmount.toFixed(2)),
      cgst:       parseFloat(cgst.toFixed(2)),
      sgst:       parseFloat(sgst.toFixed(2)),
      total:      parseFloat((taxable + gstAmount).toFixed(2)),
    });
  } catch (err) {
    return res.status(500).json({ message: "Simulation failed" });
  }
};
