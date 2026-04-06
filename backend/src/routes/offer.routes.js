import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  createOffer,
  getOffers,
  toggleOffer,
  deleteOffer,
  getCampaignPerformance,
} from "../controllers/offer.controller.js";

const router = express.Router();

router.get("/",              authenticate, authorize("OWNER"), getOffers);
router.post("/create",       authenticate, authorize("OWNER"), createOffer);
router.patch("/:id/toggle",  authenticate, authorize("OWNER"), toggleOffer);
router.delete("/:id",        authenticate, authorize("OWNER"), deleteOffer);
router.get("/performance",   authenticate, authorize("OWNER"), getCampaignPerformance);

export default router;
