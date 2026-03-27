import express from "express";
import { getBranchDashboard } from "../controllers/branchDashboard.controller.js";

const router = express.Router();

router.get("/dashboard", getBranchDashboard);

export default router;