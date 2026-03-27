import { z } from "zod";

export const bulkLabelSchema = z.object({
  branchId: z.string().uuid(),

  items: z.array(
    z.object({
      variantId: z.string().uuid(),
      quantity: z.number().int().positive().max(500),
    })
  ).min(1),
});