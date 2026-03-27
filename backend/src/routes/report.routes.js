import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  getGSTFilingEligibility,
  getGSTSummary,
} from "../controllers/report.controller.js";

const router = express.Router();

router.get(
  "/gst-eligibility",
  authenticate,
  authorize("OWNER"),
  getGSTFilingEligibility
);

router.get(
  "/gst-summary",
  authenticate,
  authorize("OWNER"),
  getGSTSummary
);
import { getSalesReport } from "../controllers/report.controller.js";

router.get(
  "/report",
  authenticate,
  authorize("OWNER"),
  getSalesReport
);
import { getProfitReport } from "../controllers/report.controller.js";

router.get(
  "/profit",
  authenticate,
  authorize("OWNER"),
  getProfitReport
);
import { getSalesAnalytics  } from "../controllers/report.controller.js";

router.get(
  "/product-analytics",
  authenticate,
  authorize("OWNER"),
  getSalesAnalytics 
);

import { getDeadStockReport  } from "../controllers/report.controller.js";
router.get(
  "/dead-stock",
  authenticate,
  authorize("OWNER"),
  getDeadStockReport
);

export default router;