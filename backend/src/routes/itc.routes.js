import express from "express";
import { generateITCReport } from "../controllers/itc.controller.js";

const router = express.Router();

router.get("/itc-report", generateITCReport);

export default router;