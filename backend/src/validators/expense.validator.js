import { z } from "zod";

export const expenseSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  amount: z.number().positive(),
  category: z.enum([
    "RENT",
    "SALARY",
    "ELECTRICITY",
    "COURIER",
    "MARKETING",
    "EMBROIDERY",
    "COMMISSION",
    "OTHER",
  ]),
  expenseDate: z.string().optional(),
});