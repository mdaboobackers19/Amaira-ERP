import express from "express";
import {
  markGSTPaid,
  markGSTFiled,
} from "../controllers/gstFiling.controller.js";

const router = express.Router();

router.post("/mark-paid", markGSTPaid);
router.post("/mark-filed", markGSTFiled);

export default router;