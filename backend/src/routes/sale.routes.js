import express from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { attachBranch } from "../middleware/branch.middleware.js";
import { autoPermission } from "../middleware/permission.middleware.js";

import {
  createSale,
  getSales,
} from "../controllers/sale.controller.js";

const router = express.Router();

router.use(authenticate, attachBranch, autoPermission);

router.post("/create", createSale);
router.get("/list", getSales);

export default router;