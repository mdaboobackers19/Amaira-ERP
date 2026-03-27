import express from "express";
import { authenticate, authorize,attachBranch } from "../middleware/auth.middleware.js";
import { createReturn } from "../controllers/return.controller.js";

const router = express.Router();
router.use(authenticate, attachBranch);

router.post(
  "/create",
  authenticate,
  attachBranch,
  authorize("OWNER", "CASHIER"),
  createReturn
);

export default router;