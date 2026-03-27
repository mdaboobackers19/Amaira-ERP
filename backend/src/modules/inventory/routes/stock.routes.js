import express from "express";

import {
  getStock,
  createStockEntry,
  approveStockEntry,
  getPendingStock,
  getStockLedger
} from "../controllers/stock.controller.js";

import { authenticate } from "../../../middleware/auth.middleware.js";

const router = express.Router();

/*
====================================================
INVENTORY STOCK LIST
====================================================
*/

router.get(
  "/list",
  authenticate,
  getStock
);

/*
====================================================
CREATE STOCK ENTRY
====================================================
*/

router.post(
  "/create",
  authenticate,
  createStockEntry
);

/*
====================================================
APPROVE STOCK
====================================================
*/

router.post(
  "/approve",
  authenticate,
  approveStockEntry
);

/*
====================================================
PENDING STOCK APPROVAL
====================================================
*/

router.get(
  "/pending",
  authenticate,
  getPendingStock
);

/*
====================================================
STOCK LEDGER
====================================================
*/

router.get(
  "/ledger",
  authenticate,
  getStockLedger
);

export default router;