export const attachBranch = (req, res, next) => {
  const branchId = req.headers["x-branch-id"];

  if (!req.user) {
    return res.status(401).json({
      message: "Unauthorized",
    });
  }

  if (!branchId) {
    return res.status(400).json({
      message: "Branch header missing",
    });
  }

  // Verify user has access to branch
  const branchAccess = req.user.userBranches?.find(
    (ub) => ub.branchId === branchId
  );

  if (!branchAccess) {
    return res.status(403).json({
      message: "Access denied for this branch",
    });
  }

  req.branchId = branchId;
  req.branchPermission = branchAccess.permission;

  next();
};