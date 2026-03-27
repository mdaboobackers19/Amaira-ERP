// backend/src/middleware/permission.middleware.js

export const checkBranchPermission = () => {
  return (req, res, next) => {
    try {
      const branchId = req.branchId;

      if (!req.user?.userBranches) {
        return res.status(403).json({
          message: "User branch data missing",
        });
      }

      const branchAccess = req.user.userBranches.find(
        (ub) => ub.branchId === branchId
      );

      if (!branchAccess) {
        return res.status(403).json({
          message: "Branch access denied",
        });
      }

      const permission = branchAccess.permission;

      // ✅ FULL → allow everything
      if (permission === "FULL") {
        return next();
      }

      // ✅ VIEW_ONLY → allow only GET
      if (permission === "VIEW_ONLY") {
        if (req.method === "GET") {
          return next();
        }

        return res.status(403).json({
          message: "View-only access",
        });
      }

      // ✅ STOCK_ONLY → allow only stock/inventory routes
      if (permission === "STOCK_ONLY") {
        if (
          req.originalUrl.includes("/stock") ||
          req.originalUrl.includes("/inventory")
        ) {
          return next();
        }

        return res.status(403).json({
          message: "Stock-only access",
        });
      }

      return res.status(403).json({
        message: "Permission denied",
      });

    } catch (error) {
      console.error(error);
      return res.status(500).json({
        message: "Permission validation failed",
      });
    }
  };
};
export const autoPermission = (req, res, next) => {
  try {
    const branchId = req.branchId;

    const branchAccess = req.user.userBranches.find(
      (ub) => ub.branchId === branchId
    );

    if (!branchAccess) {
      return res.status(403).json({
        message: "Branch access denied",
      });
    }

    const permission = branchAccess.permission;

    // GET → FULL + VIEW_ONLY
    if (req.method === "GET") {
      if (permission === "FULL" || permission === "VIEW_ONLY") {
        return next();
      }
    }

    // POST / PUT / DELETE → FULL only
    if (
      ["POST", "PUT", "DELETE"].includes(req.method) &&
      permission === "FULL"
    ) {
      return next();
    }

    return res.status(403).json({
      message: "Permission denied",
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Permission validation failed",
    });
  }
};