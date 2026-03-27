import express from "express";

// ✅ Middleware imports
import { authenticate, authorize, attachBranch } 
  from "../middleware/auth.middleware.js";

// ✅ Controller imports
import { createTransfer, approveTransfer } 
  from "../controllers/transfer.controller.js";

const router = express.Router();

router.post(
  "/create",
  authenticate,
  attachBranch,
  authorize("OWNER", "INVENTORY"),
  createTransfer
);

router.post(
  "/approve",
  authenticate,
  authorize("OWNER"),
  approveTransfer
);
export default router;