// ✅ ENHANCED: user.controller.js
// New features:
//   1. Branch assignment during user creation (branchId + permission)
//   2. Branch assignment in update (reassign / add branch)
//   3. Branch search API (≥3 chars, debounce handled client-side)
//   4. managerId support (already existed, now with branch)

import prisma from "../lib/prisma.js";
import bcrypt from "bcryptjs";

/* ─── CREATE USER (with branch assignment) ─── */
export const createUser = async (req, res) => {
  try {
    const {
      firstName, lastName, email, password, role, managerId,
      branchId,             // ✅ NEW: assign branch at creation
      branchPermission,     // ✅ NEW: FULL | VIEW_ONLY | STOCK_ONLY | CASHIER
    } = req.body;

    if (!firstName || !email || !password || !role)
      return res.status(400).json({ message: "firstName, email, password, role required" });

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ message: "Email already in use" });

    if (managerId) {
      const mgr = await prisma.user.findUnique({ where: { id: managerId } });
      if (!mgr) return res.status(400).json({ message: "Manager not found" });
    }

    if (branchId) {
      const branch = await prisma.branch.findUnique({ where: { id: branchId } });
      if (!branch) return res.status(400).json({ message: "Branch not found" });
    }

    const userCount  = await prisma.user.count();
    const employeeId = `AMB${String(userCount + 1).padStart(6, "0")}`;
    const hashed     = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        employeeId, firstName, lastName, email, password: hashed, role,
        ...(managerId ? { manager: { connect: { id: managerId } } } : {}),
        // ✅ Create branch assignment if branchId provided
        ...(branchId ? {
          userBranches: {
            create: {
              branchId,
              permission:  branchPermission || "FULL",
              isPrimary:   true,
            },
          },
        } : {}),
      },
      include: {
        manager:       { select: { id: true, firstName: true, lastName: true } },
        userBranches:  { include: { branch: true } },
      },
    });

    return res.status(201).json({
      message: "User created successfully",
      user: {
        id:          newUser.id,
        employeeId:  newUser.employeeId,
        firstName:   newUser.firstName,
        lastName:    newUser.lastName,
        email:       newUser.email,
        role:        newUser.role,
        managerId:   newUser.managerId,
        userBranches: newUser.userBranches,
      },
    });
  } catch (err) {
    console.error("createUser:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET ALL USERS ─── */
export const getAllUsers = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true, employeeId: true, firstName: true, lastName: true,
        email: true, role: true, managerId: true, createdAt: true,
        manager: { select: { id: true, firstName: true, lastName: true, employeeId: true } },
        userBranches: { include: { branch: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return res.json(users);
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET USER BY ID ─── */
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true, employeeId: true, firstName: true, lastName: true,
        email: true, role: true, managerId: true, createdAt: true,
        manager: { select: { id: true, firstName: true, lastName: true, employeeId: true } },
        userBranches: { include: { branch: true } },
      },
    });
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(user);
  } catch {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── GET ME ─── */
export const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true, employeeId: true, firstName: true, lastName: true,
        email: true, role: true, managerId: true, createdAt: true,
        manager: { select: { id: true, firstName: true, lastName: true } },
        userBranches: { include: { branch: true } },
      },
    });
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json(user);
  } catch {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── UPDATE USER (with branch assignment) ─── */
export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      firstName, lastName, role, managerId,
      branchId,            // ✅ NEW: assign/reassign branch
      branchPermission,    // ✅ NEW: permission level
    } = req.body;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.role === "OWNER" && role && role !== "OWNER") {
      const ownerCount = await prisma.user.count({ where: { role: "OWNER" } });
      if (ownerCount <= 1)
        return res.status(400).json({ message: "Cannot change role of last Owner" });
    }

    if (managerId && managerId === id)
      return res.status(400).json({ message: "User cannot be their own manager" });

    // ✅ Handle branch assignment: upsert UserBranch
    if (branchId) {
      const branch = await prisma.branch.findUnique({ where: { id: branchId } });
      if (!branch) return res.status(400).json({ message: "Branch not found" });

      await prisma.userBranch.upsert({
        where:  { userId_branchId: { userId: id, branchId } },
        update: { permission: branchPermission || "FULL" },
        create: { userId: id, branchId, permission: branchPermission || "FULL", isPrimary: false },
      });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(firstName && { firstName }),
        ...(lastName  !== undefined && { lastName }),
        ...(role      && { role }),
        ...(managerId !== undefined
          ? { manager: managerId ? { connect: { id: managerId } } : { disconnect: true } }
          : {}),
      },
      select: {
        id: true, employeeId: true, firstName: true, lastName: true,
        email: true, role: true, managerId: true,
        manager: { select: { id: true, firstName: true, lastName: true } },
        userBranches: { include: { branch: true } },
      },
    });

    return res.json({ message: "User updated", user: updated });
  } catch (err) {
    console.error("updateUser:", err);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── REMOVE BRANCH FROM USER ─── */
export const removeUserBranch = async (req, res) => {
  try {
    const { id, branchId } = req.params;
    await prisma.userBranch.deleteMany({ where: { userId: id, branchId } });
    return res.json({ message: "Branch removed from user" });
  } catch {
    return res.status(500).json({ message: "Failed" });
  }
};

/* ─── BRANCH SEARCH (≥3 chars) ─── */
export const searchBranches = async (req, res) => {
  try {
    const { q = "" } = req.query;
    if (q.trim().length < 3)
      return res.json([]);

    const branches = await prisma.branch.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { code: { contains: q, mode: "insensitive" } },
          { city: { contains: q, mode: "insensitive" } },
        ],
        isActive: true,
      },
      select: { id: true, name: true, code: true, city: true },
      take: 8,
    });
    return res.json(branches);
  } catch {
    return res.status(500).json({ message: "Search failed" });
  }
};

/* ─── UPDATE MY PROFILE ─── */
export const updateMyProfile = async (req, res) => {
  try {
    const { firstName, lastName } = req.body;
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data:  { ...(firstName && { firstName }), ...(lastName !== undefined && { lastName }) },
      select: { id: true, employeeId: true, firstName: true, lastName: true, email: true, role: true },
    });
    return res.json({ message: "Profile updated", user: updated });
  } catch {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── CHANGE PASSWORD ─── */
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword)
      return res.status(400).json({ message: "Both passwords required" });
    if (newPassword.length < 6)
      return res.status(400).json({ message: "Min 6 characters" });

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) return res.status(401).json({ message: "Current password incorrect" });

    await prisma.user.update({
      where: { id: req.user.id },
      data:  { password: await bcrypt.hash(newPassword, 10) },
    });
    return res.json({ message: "Password changed" });
  } catch {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── RESET USER PASSWORD (Owner only) ─── */
export const resetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6)
      return res.status(400).json({ message: "Min 6 characters" });

    await prisma.user.update({
      where: { id },
      data:  { password: await bcrypt.hash(newPassword, 10) },
    });
    return res.json({ message: "Password reset successfully" });
  } catch {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── DELETE USER ─── */
export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (id === req.user.id)
      return res.status(400).json({ message: "Cannot delete your own account" });

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.role === "OWNER") {
      const ownerCount = await prisma.user.count({ where: { role: "OWNER" } });
      if (ownerCount <= 1)
        return res.status(400).json({ message: "Cannot delete last Owner" });
    }

    await prisma.user.delete({ where: { id } });
    return res.json({ message: "User deleted" });
  } catch {
    return res.status(500).json({ message: "Server error" });
  }
};

/* ─── SEED PROFILE OPTIONS ─── */
export const seedProfileOptions = async (req, res) => {
  try {
    const defaults = [
      { code: "ALLOW_NEGATIVE_STOCK",    label: "Allow Negative Stock",       type: "BOOLEAN", defaultValue: "false", description: "Allow sales when stock is zero" },
      { code: "AUTO_APPROVE_STOCK",      label: "Auto Approve Stock Entries", type: "BOOLEAN", defaultValue: "true",  description: "Auto-approve for OWNER role" },
      { code: "BILL_ROUNDING",           label: "Bill Rounding",              type: "BOOLEAN", defaultValue: "false", description: "Round totals to nearest rupee" },
      { code: "GST_DEFAULT_RATE",        label: "Default GST Rate (%)",       type: "NUMBER",  defaultValue: "5",     description: "Fallback GST rate", min: 0, max: 28 },
      { code: "AUTO_LOGOUT_MINUTES",     label: "Auto Logout (minutes)",      type: "NUMBER",  defaultValue: "60",    description: "0 = disabled",      min: 0, max: 480 },
      { code: "LOW_STOCK_THRESHOLD",     label: "Low Stock Threshold",        type: "NUMBER",  defaultValue: "5",     description: "Alert below this",  min: 0, max: 1000 },
      { code: "SHOW_COST_PRICE",         label: "Show Cost Price to Staff",   type: "BOOLEAN", defaultValue: "false", description: "Allow staff to see cost price" },
      { code: "REQUIRE_CUSTOMER_MOBILE", label: "Require Customer Mobile",    type: "BOOLEAN", defaultValue: "true",  description: "Block sale without mobile" },
      { code: "THERMAL_PRINT_WIDTH",     label: "Thermal Print Width (mm)",   type: "NUMBER",  defaultValue: "80",    description: "58 or 80", min: 58, max: 80 },
      { code: "AUTO_PRINT_AFTER_SALE",   label: "Auto Print After Sale",      type: "BOOLEAN", defaultValue: "false", description: "Auto-print bill after payment" },
    ];

    let created = 0, skipped = 0;
    for (const opt of defaults) {
      const exists = await prisma.profileOption.findUnique({ where: { code: opt.code } });
      if (!exists) { await prisma.profileOption.create({ data: opt }); created++; }
      else skipped++;
    }
    return res.json({ message: `Seeded: ${created} created, ${skipped} existed` });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Seed failed" });
  }
};
