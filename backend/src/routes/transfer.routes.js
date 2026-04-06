import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import {
  createTransfer, approveTransfer, rejectTransfer, listTransfers,
} from "../controllers/transfer.controller.js";

const router = express.Router();

router.get( "/list",    authenticate, attachBranch, listTransfers);
router.post("/create",  authenticate, attachBranch, authorize("OWNER", "INVENTORY"), createTransfer);
router.post("/approve", authenticate, attachBranch, authorize("OWNER", "INVENTORY"), approveTransfer);
router.post("/reject",  authenticate, attachBranch, authorize("OWNER", "INVENTORY"), rejectTransfer);

export default router;
