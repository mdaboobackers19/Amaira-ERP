import express from "express";
import prisma from "../config/prisma.js";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const company = await prisma.CompanyProfile.findFirst();
    res.json(company);
  } catch (err) {
    res.status(500).json({ message: "Company load failed" });
  }
});

export default router;