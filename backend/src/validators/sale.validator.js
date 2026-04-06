// ✅ FIXED: sale.validator.js
// Root cause of "item discount → unable to submit":
//   itemSchema did NOT include itemDiscount field
//   saleSchema used .strict() which REJECTS any unknown field
//   → When frontend sends itemDiscount, Zod throws validation error
//   → Bill cannot be submitted

import { z } from "zod";

const paymentSchema = z.object({
  method: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER", "POD"]),
  amount: z.number().positive(),
});

// ✅ FIX: Added itemDiscount field to itemSchema
const itemSchema = z.object({
  variantId:    z.string().uuid(),
  quantity:     z.number().int().positive(),
  itemDiscount: z.number().nonnegative().optional().default(0), // ← WAS MISSING
});

const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const saleSchema = z
  .object({
    saleType: z.enum(["OFFLINE", "ONLINE"]),

    customerName: z.string().trim().min(1),
    mobileNumber: z.string().trim().min(5),

    addressLine1:    z.string().trim().optional(),
    addressLine2:    z.string().trim().optional(),
    area:            z.string().trim().optional(),
    city:            z.string().trim().optional(),
    pincode:         z.string().trim().optional(),
    state:           z.string().trim().optional(),
    country:         z.string().trim().optional(),

    gstNumber: z.string().regex(gstRegex, "Invalid GSTIN format").optional()
      .or(z.literal("")).transform(v => v || undefined),

    items:           z.array(itemSchema).min(1),
    payments:        z.array(paymentSchema).min(1),

    billDiscount:    z.number().nonnegative().optional().default(0),
    customCharges:   z.number().nonnegative().optional().default(0),
    deliveryCharges: z.number().nonnegative().optional().default(0),
  })
  // ✅ FIX: Removed .strict() — was rejecting valid fields like itemDiscount
  .superRefine((data, ctx) => {
    const totalPayment = data.payments.reduce((sum, p) => sum + p.amount, 0);
    if (totalPayment <= 0) {
      ctx.addIssue({
        path:    ["payments"],
        code:    z.ZodIssueCode.custom,
        message: "Invalid payment total",
      });
    }
  });
