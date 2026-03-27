import express from "express";
import { getGSTDashboard } from "../controllers/gstDashboard.controller.js";

const router = express.Router();

router.get("/dashboard", getGSTDashboard);

export default router;