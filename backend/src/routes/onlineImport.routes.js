import express from "express";
import { upload } from "../middleware/upload.middleware.js";
import { importOnlineOrders } from "../controllers/onlineImport.controller.js";

const router = express.Router();

router.post(
  "/upload",
  upload.single("file"),
  importOnlineOrders
);

export default router;