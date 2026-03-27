import prisma from "../config/prisma.js";

export const attachProfileOptions = async (req, res, next) => {
  try {
    if (!req.user) return next();

    const definitions = await prisma.profileOption.findMany();
    const values = await prisma.profileOptionValue.findMany();

    const resolved = {};

    for (const def of definitions) {

      // 1️⃣ USER LEVEL
      const userValue = values.find(
        v =>
          v.optionCode === def.code &&
          v.level === "USER" &&
          v.username === req.user.username
      );

      if (userValue) {
        resolved[def.code] = userValue.value;
        continue;
      }

      // 2️⃣ SITE LEVEL
      const siteValue = values.find(
        v =>
          v.optionCode === def.code &&
          v.level === "SITE"
      );

      if (siteValue) {
        resolved[def.code] = siteValue.value;
        continue;
      }

      // 3️⃣ DEFAULT LEVEL
      resolved[def.code] = def.defaultValue;
    }

    req.profileOptions = resolved;

    next();
  } catch (err) {
    console.error("Profile Resolver Error:", err);
    next(err);
  }
};
