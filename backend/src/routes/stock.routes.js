// ✅ FIXED: stock.routes.js
// ROOT CAUSE: /secure-action was placed AFTER router.use(authenticate, attachBranch)
// meaning the JWT middleware ran first on every request — including the magic email link.
// The email link has no JWT Bearer token → "No token provided" error.
//
// FIX: /secure-action is a PUBLIC route — it authenticates via its own signed JWT token
// (the approval token embedded in the email link). Move it BEFORE the global authenticate middleware.

import express from "express";
import {
  authenticate,
  authorize,
} from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import { checkBranchPermission } from "../middleware/permission.middleware.js";
import {
  createStockEntry,
  approveStockEntry,
  rejectStockEntry,
  secureApprovalAction,
  getPendingStock,
  getStockLedger,
} from "../controllers/stock.controller.js";

const router = express.Router();

// ✅ FIX: PUBLIC route — must be BEFORE router.use(authenticate)
// This route is called from an email magic link. It has NO Bearer token.
// It authenticates itself via the signed JWT in the query string.
router.get("/secure-action", secureApprovalAction);

// All other routes require a valid JWT session
router.use(authenticate, attachBranch);

router.post("/create",   authorize("OWNER", "INVENTORY"), checkBranchPermission(), createStockEntry);
router.post("/approve",  authorize("OWNER"),               checkBranchPermission(), approveStockEntry);
router.post("/reject",   authorize("OWNER"),               checkBranchPermission(), rejectStockEntry);
router.get( "/pending",  authorize("OWNER"),               checkBranchPermission(), getPendingStock);
router.get( "/ledger",   authorize("OWNER", "INVENTORY"),  checkBranchPermission(), getStockLedger);

export default router;
