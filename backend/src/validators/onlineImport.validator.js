import { z } from "zod";

export const onlineImportSchema = z.object({
  platform: z.enum([
    "AMAZON_IN",
    "AMAZON_COM",
    "FLIPKART",
    "MEESHO",
    "MYNTRA",
  ]),
  branchId: z.string().uuid(),
});