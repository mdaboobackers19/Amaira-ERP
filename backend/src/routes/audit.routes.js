import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const router = express.Router();

router.get(
  "/",
  authenticate,
  authorize("OWNER"),
  async (req, res) => {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 200
    });

    res.json(logs);
  }
);

export default router;