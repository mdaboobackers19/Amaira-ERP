import express from "express";
import { getProfitLossReport } from "../controllers/pl.controller.js";

const router = express.Router();

router.get("/report", getProfitLossReport);

export default router;