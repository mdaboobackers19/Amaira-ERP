import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

const router = express.Router();

// Only OWNER can access this
router.get(
  "/owner-only",
  authenticate,
  authorize("OWNER"),
  (req, res) => {
    res.json({
      message: "Welcome Owner 👑",
      user: req.user,
    });
  }
);

// OWNER + CASHIER allowed
router.get(
  "/billing-access",
  authenticate,
  authorize("OWNER", "CASHIER"),
  (req, res) => {
    res.json({
      message: "Billing module access granted",
      role: req.user.role,
    });
  }
);

export default router;