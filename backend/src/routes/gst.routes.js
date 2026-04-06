import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import { generateGSTReport, exportGSTR1 } from "../controllers/gst.controller.js";

const router = express.Router();

router.get("/report",    authenticate, authorize("OWNER"), generateGSTReport);
router.get("/export/gstr1", authenticate, authorize("OWNER"), exportGSTR1);

export default router;
