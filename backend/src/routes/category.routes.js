import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  createCategory, getCategories, getProductTypes,
  updateCategory, deleteCategory, bulkDeleteCategories,
} from "../controllers/category.controller.js";

const router = express.Router();

router.get(    "/",              authenticate, getCategories);
router.get(    "/product-types", authenticate, getProductTypes);
router.post(   "/create",        authenticate, authorize("OWNER"), createCategory);
router.patch(  "/:id",           authenticate, authorize("OWNER"), updateCategory);
router.delete( "/bulk",          authenticate, authorize("OWNER"), bulkDeleteCategories);
router.delete( "/:id",           authenticate, authorize("OWNER"), deleteCategory);

export default router;
