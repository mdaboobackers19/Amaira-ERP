import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  searchProfileOptions,
  getOptionValues,
  saveScopedValue,
  deleteScopedValue
} from "../controllers/profileOption.controller.js";

const router = express.Router();

router.get(
  "/",
  authenticate,
  authorize("OWNER", "PARTNER"),
  searchProfileOptions
);

router.get(
  "/:code/values",
  authenticate,
  authorize("OWNER", "PARTNER"),
  getOptionValues
);

router.post(
  "/:code/value",
  authenticate,
  authorize("OWNER", "PARTNER"),
  saveScopedValue
);

router.delete(
  "/:code/value",
  authenticate,
  authorize("OWNER", "PARTNER"),
  deleteScopedValue
);

export default router;