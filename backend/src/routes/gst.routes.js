import express from "express";
import { generateGSTReport } from "../controllers/gst.controller.js";

const router = express.Router();

router.get("/report", generateGSTReport);

export default router;