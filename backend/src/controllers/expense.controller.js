// ✅ FIXED: expense.controller.js
// Added: edit expense, delete expense
// Added: role-based access — Cashier/Inventory can create/edit, only Owner can delete

import prisma from "../lib/prisma.js";

const CATEGORY_MAP = {
  rent: "RENT", salary: "SALARY", salaries: "SALARY",
  electricity: "ELECTRICITY", utilities: "ELECTRICITY",
  courier: "COURIER", transport: "COURIER",
  marketing: "MARKETING", embroidery: "EMBROIDERY",
  commission: "COMMISSION", maintenance: "OTHER", other: "OTHER",
};
const VALID_CATEGORIES = ["RENT","SALARY","ELECTRICITY","COURIER","MARKETING","EMBROIDERY","COMMISSION","OTHER"];

const normalizeCategory = (cat) => {
  if (!cat) return "OTHER";
  const upper = cat.toUpperCase();
  if (VALID_CATEGORIES.includes(upper)) return upper;
  return CATEGORY_MAP[cat.toLowerCase()] || "OTHER";
};

/* ─── CREATE ─── */
export const createExpense = async (req, res) => {
  try {
    const branchId = req.branchId;
    const title    = (req.body.title || req.body.description || "").trim();
    const { amount, category, expenseDate, date } = req.body;

    if (!title)                                              return res.status(400).json({ message: "Description is required" });
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) return res.status(400).json({ message: "Valid positive amount required" });
    if (!category)                                           return res.status(400).json({ message: "Category is required" });
    if (!branchId)                                           return res.status(400).json({ message: "Branch header missing" });

    const expense = await prisma.expense.create({
      data: {
        title,
        description: req.body.description?.trim() || title,
        amount:      parseFloat(Number(amount).toFixed(2)),
        category:    normalizeCategory(category),
        expenseDate: expenseDate || date ? new Date(expenseDate || date) : new Date(),
        branchId,
      },
    });

    return res.status(201).json({ message: "Expense recorded", expense });
  } catch (err) {
    console.error("createExpense:", err);
    return res.status(500).json({ message: "Failed to create expense" });
  }
};

/* ─── GET ALL ─── */
export const getExpenses = async (req, res) => {
  try {
    const branchId = req.branchId;
    const { from, to } = req.query;

    const where = { branchId };
    if (from && to) {
      where.expenseDate = { gte: new Date(from), lte: new Date(to) };
    }

    const expenses = await prisma.expense.findMany({
      where,
      orderBy: { expenseDate: "desc" },
    });

    const total = expenses.reduce((s, e) => s + e.amount, 0);
    const byCategory = expenses.reduce((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + e.amount;
      return acc;
    }, {});

    return res.json({ totalExpense: total, byCategory, expenses });
  } catch {
    return res.status(500).json({ message: "Failed to fetch expenses" });
  }
};

/* ─── UPDATE ─── */
// Allowed by: OWNER, CASHIER, INVENTORY
export const updateExpense = async (req, res) => {
  try {
    const { id }   = req.params;
    const branchId = req.branchId;

    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) return res.status(404).json({ message: "Expense not found" });
    if (expense.branchId !== branchId) return res.status(403).json({ message: "Access denied" });

    const title    = req.body.title || req.body.description;
    const { amount, category, expenseDate } = req.body;

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        ...(title      && { title: title.trim(), description: title.trim() }),
        ...(amount     && { amount: parseFloat(Number(amount).toFixed(2)) }),
        ...(category   && { category: normalizeCategory(category) }),
        ...(expenseDate && { expenseDate: new Date(expenseDate) }),
      },
    });

    return res.json({ message: "Expense updated", expense: updated });
  } catch {
    return res.status(500).json({ message: "Update failed" });
  }
};

/* ─── DELETE ─── */
// Role rule: ONLY OWNER can delete
export const deleteExpense = async (req, res) => {
  try {
    const { id }   = req.params;
    const branchId = req.branchId;

    // Role check is handled in route middleware (authorize("OWNER"))
    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) return res.status(404).json({ message: "Expense not found" });
    if (expense.branchId !== branchId) return res.status(403).json({ message: "Access denied" });

    await prisma.expense.delete({ where: { id } });
    return res.json({ message: "Expense deleted" });
  } catch {
    return res.status(500).json({ message: "Delete failed" });
  }
};
