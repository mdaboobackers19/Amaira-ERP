import express from "express";
import prisma from "../config/prisma.js";

const router = express.Router();

/* GET PENDING NOTIFICATIONS */
router.get("/pending", async (req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 20
    });

    res.json(notifications);
  } catch (err) {
    res.status(500).json({ message: "Failed to load notifications" });
  }
});

export default router;