import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import { createReturn, getReturns } from "../controllers/return.controller.js";

const router = express.Router();

router.use(authenticate, attachBranch);

router.get(  "/list",    getReturns);
router.post( "/create",  authorize("OWNER", "CASHIER"), createReturn);

export default router;
