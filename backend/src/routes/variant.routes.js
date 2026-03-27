import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js"; 
import { autoPermission } from "../middleware/permission.middleware.js";

import {
  createVariant,
  getVariants,
  getVariantByBarcode,
  searchVariants,
} from "../controllers/variant.controller.js";

const router = express.Router();

// Create
router.post(
  "/create",
  authenticate,
  attachBranch,
  autoPermission,
  //authorize("OWNER", "INVENTORY"),
  createVariant
);

// Get all
router.get(
  "/",
  authenticate,
  attachBranch,
  autoPermission,
  getVariants
);

// Barcode
router.get(
  "/barcode/:barcode",
  authenticate,
  attachBranch, 
  //authorize("OWNER", "CASHIER", "INVENTORY"),
  autoPermission, // ✅ better than authorize
  getVariantByBarcode
);

// Search (NEW)
router.get(
  "/search",
  authenticate,
  attachBranch,
  autoPermission,
  searchVariants
);

export default router;