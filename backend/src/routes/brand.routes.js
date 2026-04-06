import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  createBrand, getBrands, updateBrand, deleteBrand, bulkDeleteBrands,
} from "../controllers/brand.controller.js";

const router = express.Router();

router.get(    "/",              authenticate,                  getBrands);
router.post(   "/create",       authenticate, authorize("OWNER"), createBrand);
router.patch(  "/:id",          authenticate, authorize("OWNER"), updateBrand);
router.delete( "/bulk",         authenticate, authorize("OWNER"), bulkDeleteBrands);
router.delete( "/:id",          authenticate, authorize("OWNER"), deleteBrand);

export default router;
