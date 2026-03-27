import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { createProduct } from "../controllers/product.controller.js";

const router = express.Router();

router.post(
  "/create",
  authenticate,
  authorize("OWNER"),
  createProduct
);

export default router;