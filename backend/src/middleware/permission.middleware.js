// ✅ FIXED: permission.middleware.js
// ROOT CAUSE of "Cashier unable to create sale":
//   autoPermission allowed POST only when permission === "FULL"
//   Cashiers have permission = "CASHIER" in UserBranch table
//   Fix: CASHIER permission now allows POST on /sales routes

export const checkBranchPermission = () => {
  return (req, res, next) => {
    try {
      const branchId = req.branchId;

      if (!req.user?.userBranches) {
        return res.status(403).json({ message: "User branch data missing" });
      }

      const branchAccess = req.user.userBranches.find(
        (ub) => ub.branchId === branchId
      );

      if (!branchAccess) {
        return res.status(403).json({ message: "Branch access denied" });
      }

      const permission = branchAccess.permission;

      if (permission === "FULL") return next();

      if (permission === "VIEW_ONLY") {
        if (req.method === "GET") return next();
        return res.status(403).json({ message: "View-only access" });
      }

      if (permission === "STOCK_ONLY") {
        if (
          req.originalUrl.includes("/stock") ||
          req.originalUrl.includes("/inventory") ||
          req.originalUrl.includes("/variants")
        ) return next();
        return res.status(403).json({ message: "Stock-only access" });
      }

      // ✅ FIX: CASHIER permission can access sales routes
      if (permission === "CASHIER") {
        if (
          req.originalUrl.includes("/sales") ||
          req.originalUrl.includes("/returns") ||
          req.method === "GET"
        ) return next();
        return res.status(403).json({ message: "Cashier cannot perform this action" });
      }

      return res.status(403).json({ message: "Permission denied" });

    } catch (error) {
      console.error(error);
      return res.status(500).json({ message: "Permission validation failed" });
    }
  };
};

// ✅ FIXED: autoPermission — CASHIER can POST to sales routes
export const autoPermission = (req, res, next) => {
  try {
    const branchId = req.branchId;

    const branchAccess = req.user.userBranches?.find(
      (ub) => ub.branchId === branchId
    );

    if (!branchAccess) {
      return res.status(403).json({ message: "Branch access denied" });
    }

    const permission = branchAccess.permission;
    const userRole   = req.user.role;

    // GET → all permissions except none
    if (req.method === "GET") {
      if (["FULL", "VIEW_ONLY", "CASHIER", "STOCK_ONLY"].includes(permission)) {
        return next();
      }
    }

    // POST / PUT / DELETE
    if (["POST", "PUT", "DELETE"].includes(req.method)) {
      // FULL → always
      if (permission === "FULL") return next();

      // ✅ FIX: CASHIER permission + CASHIER/OWNER role → allow sales/returns
      if (
        (permission === "CASHIER" || userRole === "CASHIER" || userRole === "OWNER") &&
        (req.originalUrl.includes("/sales") || req.originalUrl.includes("/returns"))
      ) {
        return next();
      }

      // STOCK_ONLY → allow stock operations
      if (
        permission === "STOCK_ONLY" &&
        (req.originalUrl.includes("/stock") ||
         req.originalUrl.includes("/inventory") ||
         req.originalUrl.includes("/variants"))
      ) {
        return next();
      }
    }

    return res.status(403).json({ message: "Permission denied" });

  } catch (error) {
    console.error("autoPermission error:", error);
    return res.status(500).json({ message: "Permission validation failed" });
  }
};
