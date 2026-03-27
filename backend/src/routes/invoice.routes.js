import express from "express";
import { generateInvoice } from "../controllers/invoice.controller.js";

const router = express.Router();

router.get("/a4/:saleId", (req, res) => {
  req.query.format = "A4";
  generateInvoice(req, res);
});

router.get("/thermal/:saleId", (req, res) => {
  req.query.format = "THERMAL";
  generateInvoice(req, res);
});

export default router;