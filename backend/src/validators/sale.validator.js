import { z } from "zod";

/* ================================
   Payment Schema
================================ */
const paymentSchema = z.object({
  method: z.enum([
    "CASH",
    "CARD",
    "UPI",
    "BANK_TRANSFER",
    "POD",
  ]),
  amount: z.number().positive(),
});

/* ================================
   Item Schema
================================ */
const itemSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().positive(),
});

/* ================================
   GST Number Validation (India Basic)
================================ */
const gstRegex =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/* ================================
   MAIN SALE SCHEMA
================================ */
export const saleSchema = z
  .object({
    saleType: z.enum(["OFFLINE", "ONLINE"]),

    customerName: z.string().trim().min(1),
    mobileNumber: z.string().trim().min(5),

    addressLine1: z.string().trim().optional(),
    addressLine2: z.string().trim().optional(),
    area: z.string().trim().optional(),
    city: z.string().trim().optional(),
    pincode: z.string().trim().optional(),
    state: z.string().trim().optional(),
    country: z.string().trim().optional(),

    gstNumber: z
      .string()
      .regex(gstRegex, "Invalid GST format")
      .optional(),

    items: z.array(itemSchema).min(1),

    payments: z.array(paymentSchema).min(1),

    billDiscount: z.number().nonnegative().optional().default(0),
    customCharges: z.number().nonnegative().optional().default(0),
    deliveryCharges: z.number().nonnegative().optional().default(0),
  })
  .strict()
  .superRefine((data, ctx) => {
    const totalPayment = data.payments.reduce(
      (sum, p) => sum + p.amount,
      0
    );

    if (totalPayment <= 0) {
      ctx.addIssue({
        path: ["payments"],
        code: z.ZodIssueCode.custom,
        message: "Invalid payment total",
      });
    }
  });