import { PrismaClient } from "@prisma/client";
import { expenseSchema } from "../validators/expense.validator.js";

const prisma = new PrismaClient();

export const createExpense = async (req, res) => {
  try {

    const parsed = expenseSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.format(),
      });
    }

    const expense = await prisma.expense.create({
      data: parsed.data,
    });

    res.status(201).json({
      message: "Expense added",
      expense,
    });

  } catch (error) {
    res.status(500).json({
      message: "Failed to create expense",
    });
  }
};
export const getExpenses = async (req, res) => {
  try {

    const { from, to } = req.query;

    const expenses = await prisma.expense.findMany({
      where: {
        expenseDate: {
          gte: new Date(from),
          lte: new Date(to),
        },
      },
      orderBy: { expenseDate: "desc" },
    });

    const total = expenses.reduce(
      (sum, e) => sum + e.amount,
      0
    );

    res.json({
      totalExpense: total,
      expenses,
    });

  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch expenses",
    });
  }
};