import express from "express";
import { authenticate, authorize } from "../middleware/auth.middleware.js";
import {
  createUser, getAllUsers, getUserById, getMe,
  updateUser, updateMyProfile, changePassword,
  resetUserPassword, deleteUser, seedProfileOptions,
  removeUserBranch, searchBranches,
} from "../controllers/user.controller.js";

const router = express.Router();

// ── Self routes ────────────────────────────────────────────
router.get(  "/me",                authenticate, getMe);
router.patch("/me",                authenticate, updateMyProfile);
router.post( "/me/change-password",authenticate, changePassword);

// ── Branch search (≥3 chars) — used in user create/edit forms ──
router.get(  "/search-branches",   authenticate, authorize("OWNER"), searchBranches);

// ── Owner management ───────────────────────────────────────
router.get(    "/",                       authenticate, authorize("OWNER"), getAllUsers);
router.get(    "/:id",                    authenticate, authorize("OWNER"), getUserById);
router.post(   "/create",                 authenticate, authorize("OWNER"), createUser);
router.patch(  "/:id",                    authenticate, authorize("OWNER"), updateUser);
router.delete( "/:id/branch/:branchId",   authenticate, authorize("OWNER"), removeUserBranch);
router.post(   "/:id/reset-password",     authenticate, authorize("OWNER"), resetUserPassword);
router.delete( "/:id",                    authenticate, authorize("OWNER"), deleteUser);

// ── Seed ───────────────────────────────────────────────────
router.post("/seed-profile-options", authenticate, authorize("OWNER"), seedProfileOptions);

export default router;
