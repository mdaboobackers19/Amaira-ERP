// ✅ FIXED: report.routes.js
// Key fix: Added attachBranch middleware so reports are branch-scoped
// Without this, branchId is undefined → dead stock and profit queries fail

import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import {
  getSalesReport,
  getProfitReport,
  getSalesAnalytics,
  getDeadStockReport,
  getGSTFilingEligibility,
  getGSTSummary,
} from "../controllers/report.controller.js";

const router = express.Router();

// ✅ FIX: attachBranch on all report routes
router.use(authenticate, attachBranch);

router.get("/report",          authorize("OWNER"), getSalesReport);
router.get("/profit",          authorize("OWNER"), getProfitReport);
router.get("/product-analytics", authorize("OWNER"), getSalesAnalytics);
router.get("/dead-stock",      authorize("OWNER"), getDeadStockReport);
router.get("/gst-eligibility", authorize("OWNER"), getGSTFilingEligibility);
router.get("/gst-summary",     authorize("OWNER"), getGSTSummary);

export default router;
