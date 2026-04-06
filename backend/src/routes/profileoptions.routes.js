import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  getAllOptionsWithValues,
  upsertSiteValue,
  upsertUserValue,
  resetToDefault,
  resetUserValue,
  searchProfileOptions,
  getOptionValues,
} from "../controllers/profileOption.controller.js";

const router = express.Router();

// ── All options with site + user values (Oracle grid) ──────
router.get(    "/all",                  authenticate, authorize("OWNER"), getAllOptionsWithValues);

// ── Site-level upsert / reset ─────────────────────────────
router.put(    "/:code/site-value",     authenticate, authorize("OWNER"), upsertSiteValue);
router.delete( "/:code/site-value",     authenticate, authorize("OWNER"), resetToDefault);

// ── User-level upsert / reset ─────────────────────────────
router.put(    "/:code/user-value",     authenticate, authorize("OWNER"), upsertUserValue);
router.delete( "/:code/user-value",     authenticate, authorize("OWNER"), resetUserValue);

// ── Search + scoped values ────────────────────────────────
router.get(    "/",                     authenticate, authorize("OWNER"), searchProfileOptions);
router.get(    "/:code/values",         authenticate, authorize("OWNER"), getOptionValues);

export default router;
