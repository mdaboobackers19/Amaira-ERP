import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { createProduct, getProducts, updateProduct, deleteProduct, bulkDeleteProducts } from "../controllers/product.controller.js";

const router = express.Router();

router.get(    "/",       authenticate, getProducts);
router.post(   "/create", authenticate, authorize("OWNER"), createProduct);
router.patch(  "/:id",    authenticate, authorize("OWNER"), updateProduct);
router.delete( "/bulk",   authenticate, authorize("OWNER"), bulkDeleteProducts);
router.delete( "/:id",    authenticate, authorize("OWNER"), deleteProduct);

export default router;
