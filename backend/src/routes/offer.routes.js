import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { createOffer } from "../controllers/offer.controller.js";

const router = express.Router();

router.post(
  "/create",
  authenticate,
  authorize("OWNER"),
  createOffer
);
import { getCampaignPerformance } from "../controllers/offer.controller.js";

router.get(
  "/performance",
  authenticate,
  authorize("OWNER"),
  getCampaignPerformance
);

export default router;