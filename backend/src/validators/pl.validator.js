import { z } from "zod";

export const plQuerySchema = z.object({
  type: z.enum(["MONTHLY", "YEARLY", "CUSTOM"]),

  month: z
    .string()
    .regex(/^(0?[1-9]|1[0-2])$/)
    .optional(),

  year: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),

  from: z.string().optional(),
  to: z.string().optional(),
});
