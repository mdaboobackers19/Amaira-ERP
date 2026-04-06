import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { attachBranch }  from "../middleware/branch.middleware.js";
import { autoPermission } from "../middleware/permission.middleware.js";
import {
  createVariant, getVariants, getVariantByBarcode, searchVariants,
  getVariantBranchStock, updateVariant, deleteVariant, bulkDeleteVariants,
} from "../controllers/variant.controller.js";

const router = express.Router();

router.get(    "/",                  authenticate, attachBranch, autoPermission, getVariants);
router.post(   "/create",            authenticate, attachBranch, autoPermission, createVariant);
router.get(    "/barcode/:barcode",  authenticate, attachBranch, autoPermission, getVariantByBarcode);
router.get(    "/search",            authenticate, attachBranch, autoPermission, searchVariants);
router.get(    "/:id/branch-stock",  authenticate, getVariantBranchStock);
router.patch(  "/:id",              authenticate, authorize("OWNER", "INVENTORY"), updateVariant);
router.delete( "/bulk",             authenticate, authorize("OWNER"), bulkDeleteVariants);
router.delete( "/:id",              authenticate, authorize("OWNER"), deleteVariant);

export default router;
