// ✅ FIXED: expense.routes.js
// Role rules:
//   CREATE → OWNER, CASHIER, INVENTORY
//   UPDATE → OWNER, CASHIER, INVENTORY
//   DELETE → OWNER only

import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import { createExpense, getExpenses, updateExpense, deleteExpense } from "../controllers/expense.controller.js";

const router = express.Router();

router.use(authenticate, attachBranch);

router.get(    "/list",   getExpenses);
router.post(   "/create", authorize("OWNER","CASHIER","INVENTORY"), createExpense);
router.patch(  "/:id",    authorize("OWNER","CASHIER","INVENTORY"), updateExpense);
router.delete( "/:id",    authorize("OWNER"), deleteExpense);   // OWNER only

export default router;
