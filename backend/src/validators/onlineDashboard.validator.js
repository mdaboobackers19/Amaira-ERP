import { z } from "zod";

export const onlineDashboardSchema = z.object({
  branchId: z.string().uuid(),
});