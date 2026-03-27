import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  createCategory,
  getCategories,
  getProductTypes,
} from "../controllers/category.controller.js";

const router = express.Router();

// Create Category (Owner only)
router.post(
  "/create",
  authenticate,
  authorize("OWNER"),
  createCategory
);

// Get all categories
router.get("/", authenticate, getCategories);

// Get only Level 3 categories (Product Types)
router.get("/product-types", authenticate, getProductTypes);

export default router;