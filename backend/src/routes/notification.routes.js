import prisma from "../lib/prisma.js";
// ✅ FIXED: notification.routes.js
// Root cause: only had /pending endpoint, no GET /all, no mark-read, no create
// Frontend was calling GET /notifications (not /notifications/pending) → blank panel

import express from "express";
import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

/* ─── GET ALL (last 30 days) ─── */
router.get("/", authenticate, async (req, res) => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const notifications = await prisma.notification.findMany({
      where: {
        createdAt: { gte: thirtyDaysAgo },
        OR: [
          { branchId: null },
          { branchId: req.headers["x-branch-id"] || undefined },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return res.json(notifications);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Failed to load notifications" });
  }
});

/* ─── GET PENDING ─── */
router.get("/pending", authenticate, async (req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: {
        status: "PENDING",
        OR: [
          { branchId: null },
          { branchId: req.headers["x-branch-id"] || undefined },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return res.json(notifications);
  } catch {
    return res.status(500).json({ message: "Failed to load notifications" });
  }
});

/* ─── MARK ONE AS READ ─── */
router.patch("/:id/read", authenticate, async (req, res) => {
  try {
    const updated = await prisma.notification.update({
      where: { id: req.params.id },
      data:  { status: "READ" },
    });
    return res.json(updated);
  } catch {
    return res.status(500).json({ message: "Failed to mark as read" });
  }
});

/* ─── MARK ALL AS READ ─── */
router.patch("/read-all", authenticate, async (req, res) => {
  try {
    const branchId = req.headers["x-branch-id"];
    await prisma.notification.updateMany({
      where: {
        status: "PENDING",
        OR: [{ branchId: null }, { branchId: branchId || undefined }],
      },
      data: { status: "READ" },
    });
    return res.json({ message: "All marked as read" });
  } catch {
    return res.status(500).json({ message: "Failed" });
  }
});

/* ─── CREATE NOTIFICATION (internal helper — also useful for testing) ─── */
router.post("/", authenticate, async (req, res) => {
  try {
    const { title, message, type = "INFO", branchId } = req.body;
    if (!title || !message) return res.status(400).json({ message: "title and message required" });

    const notification = await prisma.notification.create({
      data: { title, message, type, branchId: branchId || null, status: "PENDING" },
    });
    return res.status(201).json(notification);
  } catch {
    return res.status(500).json({ message: "Failed to create notification" });
  }
});

/* ─── DELETE OLD NOTIFICATIONS (cleanup — older than 30 days) ─── */
router.delete("/cleanup", authenticate, async (req, res) => {
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const result = await prisma.notification.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    return res.json({ message: `Deleted ${result.count} old notifications` });
  } catch {
    return res.status(500).json({ message: "Cleanup failed" });
  }
});

export default router;
