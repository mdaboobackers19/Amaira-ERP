import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { upload } from "../middleware/upload.middleware.js";
import { bulkUploadProducts } from "../controllers/bulk.controller.js";

const router = express.Router();

router.post(
  "/products",
  authenticate,
  authorize("OWNER"),
  upload.single("file"),  // IMPORTANT: field name must be "file"
  bulkUploadProducts
);

export default router;