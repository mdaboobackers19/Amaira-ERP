import express from "express";
import { createUser } from "../controllers/user.controller.js";
import { authenticate, authorize } from "../middleware/auth.middleware.js";

const router = express.Router();

// Only OWNER can create users
router.post(
  "/create",
  authenticate,
  authorize("OWNER"),
  createUser
);

export default router;