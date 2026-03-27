import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient(); //


// Verify token

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
	
	 //console.log("Decoded:", decoded);	

    // 🔥 FETCH USER WITH BRANCHES
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      include: {
        userBranches: true,
      },
    });

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    req.user = user; // ✅ now includes userBranches

    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
  
};

// Role-based restriction

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    console.log("User role:", req.user.role);
    console.log("Users can only be created with the Allowed roles:", allowedRoles);

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: "Access denied: insufficient permissions",
      });
    }
    next();
  };
};

export const attachBranch = (req, res, next) => {
  // Example: take branchId from token or header
  req.branchId = req.headers["x-branch-id"];
  next();
};