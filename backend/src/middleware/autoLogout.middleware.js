export const autoLogoutMiddleware = (req, res, next) => {

  if (!req.user) return next();

  const enabled =
    req.profileOptions?.AUTO_LOGOUT_ENABLED === "YES";

  const timeout =
    Number(req.profileOptions?.AUTO_LOGOUT_TIMEOUT || 30);

  if (!enabled) return next();

  const lastActivity = req.session.lastActivity;

  if (lastActivity) {
    const diff =
      (Date.now() - new Date(lastActivity).getTime()) / 60000;

    if (diff > timeout) {
      return res.status(440).json({
        message: "Session expired"
      });
    }
  }

  req.session.lastActivity = new Date();

  next();
};