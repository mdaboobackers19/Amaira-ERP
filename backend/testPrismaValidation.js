// testPrismaValidation.js
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function validate() {
  try {
    await prisma.sale.findFirst();
    console.log("Prisma schema is valid and connected.");
  } catch (err) {
    console.error("Schema mismatch:", err);
  }
}

validate();