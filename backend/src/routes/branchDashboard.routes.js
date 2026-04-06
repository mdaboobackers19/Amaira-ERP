// ✅ FIXED: branchDashboard.routes.js
// Added: GET /branch/all — returns ALL branches in the system
// Used by: TransfersPage dropdown (must show all branches, not just user's assigned ones)
// Without this, an OWNER with only 1 branch assignment sees "No other branches available"
// even when other branches exist in the DB.

import express from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import prisma from "../lib/prisma.js";
import { getBranchDashboard } from "../controllers/branchDashboard.controller.js";

const router = express.Router();

router.get("/dashboard", authenticate, attachBranch, getBranchDashboard);

// ✅ NEW: Returns all branches — for Transfer dropdown and other cross-branch features
// Any authenticated user can call this (needed for INVENTORY role too)
router.get("/all", authenticate, async (req, res) => {
  try {
    const branches = await prisma.branch.findMany({
      select: {
        id:   true,
        name: true,
        code: true,
      },
      orderBy: { name: "asc" },
    });
    return res.json(branches);
  } catch (err) {
    console.error("getAllBranches:", err);
    return res.status(500).json({ message: "Failed to fetch branches" });
  }
});

export default router;
