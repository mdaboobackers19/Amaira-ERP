import express from "express";
import { getOnlineDashboard } from "../controllers/onlineDashboard.controller.js";

const router = express.Router();

router.get("/dashboard", getOnlineDashboard);

export default router;