import express from "express";
import { bulkThermalPrint } from "../controllers/bulkPrint.controller.js";

const router = express.Router();

router.get("/online-thermal", bulkThermalPrint);

export default router;