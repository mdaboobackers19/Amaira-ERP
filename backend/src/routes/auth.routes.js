import express from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { login } from "../controllers/auth.controller.js";

const router = express.Router();

// ==========================
// LOGIN
// ==========================
router.post("/login", login);

// ==========================
// GET CURRENT USER
// ==========================
router.get("/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

export default router;