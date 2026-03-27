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
  secureStockAction,
  getPendingStock,
  getStockLedger,
} from "../controllers/stock.controller.js";

const router = express.Router();

/*
====================================================
GLOBAL MIDDLEWARE
====================================================
*/
router.use(authenticate, attachBranch);

/*
====================================================
SECURE TEST ACTION
====================================================
*/
router.get(
  "/secure-action",
  checkBranchPermission(),
  secureStockAction
);

/*
====================================================
CREATE STOCK ENTRY
OWNER + INVENTORY ROLE
FULL or STOCK_ONLY permission allowed
====================================================
*/
router.post(
  "/create",
  authorize("OWNER", "INVENTORY"),
  checkBranchPermission(),
  createStockEntry
);

/*
====================================================
APPROVE STOCK
OWNER ONLY
FULL permission required
====================================================
*/
router.post(
  "/approve",
  authorize("OWNER"),
  checkBranchPermission(),
  approveStockEntry
);

/*
====================================================
REJECT STOCK
OWNER ONLY
FULL permission required
====================================================
*/
router.post(
  "/reject",
  authorize("OWNER"),
  checkBranchPermission(),
  rejectStockEntry
);

/*
====================================================
GET PENDING STOCK
OWNER ONLY
VIEW allowed
====================================================
*/
router.get(
  "/pending",
  authorize("OWNER"),
  checkBranchPermission(),
  getPendingStock
);

/*
====================================================
GET STOCK LEDGER
OWNER + INVENTORY
====================================================
*/
router.get(
  "/ledger",
  authorize("OWNER", "INVENTORY"),
  checkBranchPermission(),
  getStockLedger
);

export default router;