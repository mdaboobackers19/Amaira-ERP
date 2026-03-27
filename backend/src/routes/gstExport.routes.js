import express from "express";
import { exportGSTR1 } from "../controllers/gstExport.controller.js";

const router = express.Router();

router.get("/gstr1-export", exportGSTR1);

export default router;