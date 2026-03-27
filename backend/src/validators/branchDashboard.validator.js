import { z } from "zod";

export const branchDashboardSchema = z.object({
  branchId: z.string().uuid(),
  type: z.enum(["MONTHLY", "YEARLY", "CUSTOM"]),
  month: z.string().optional(),
  year: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});