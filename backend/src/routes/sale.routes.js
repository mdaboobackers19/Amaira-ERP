import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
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


//router.post("/create", authorize("OWNER", "CASHIER"), createSale);
//router.get( "/list",   authorize("OWNER", "CASHIER"), getSales);

export default router;



