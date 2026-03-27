import express from "express";

const router = express.Router();

router.get("/owner-only", (req, res) => {
  res.json({ message: "Welcome Owner 👑" });
});

export default router;