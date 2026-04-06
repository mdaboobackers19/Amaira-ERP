import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  createRule, getRules, updateRule, deleteRule, simulateGST,
} from "../controllers/gstRules.controller.js";

const router = express.Router();

// ✅ FIX: /simulate MUST be before /:id to prevent Express treating 'simulate' as an id
router.get(    "/rules/simulate", authenticate, simulateGST);
router.get(    "/rules",          authenticate, getRules);
router.post(   "/rules",          authenticate, authorize("OWNER"), createRule);
router.patch(  "/rules/:id",      authenticate, authorize("OWNER"), updateRule);
router.delete( "/rules/:id",      authenticate, authorize("OWNER"), deleteRule);

export default router;
