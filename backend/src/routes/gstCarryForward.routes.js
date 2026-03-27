import express from "express";
import { processGSTMonth } from "../controllers/gstCarryForward.controller.js";

const router = express.Router();

router.post("/process-month", processGSTMonth);

export default router;