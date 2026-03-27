import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { createBrand, getBrands } from "../controllers/brand.controller.js";

const router = express.Router();

// Only OWNER can create brand
router.post(
  "/create",
  authenticate,
  authorize("OWNER"),
  //authorize("OWNER","INVENTORY"),
  createBrand
);

// All logged-in users can view brands
router.get("/", authenticate, getBrands);

export default router;