import express from "express";
import {
  printSingleLabel,
  printBulkLabels,
} from "../controllers/label.controller.js";

const router = express.Router();

router.get("/single", printSingleLabel);
//router.get("/bulk", printBulkLabels);
router.post("/bulk", printBulkLabels);

export default router;