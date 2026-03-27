import express from "express";
import { authenticate, authorize, attachBranch } 
  from "../middleware/auth.middleware.js";
import {
  createExpense,
  getExpenses,
} from "../controllers/expense.controller.js";

const router = express.Router();

//router.post("/create", createExpense);
router.post(
  "/create",
  authenticate,
  authorize("OWNER"),
  attachBranch,
  createExpense
);


router.get(
  "/list",
  authenticate,
  attachBranch,
  getExpenses
);

export default router;