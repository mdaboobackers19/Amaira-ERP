import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const resolveProfileOption = async (optionCode, username) => {
  // 1️⃣ Check USER level override
  const userLevel = await prisma.profileOption.findFirst({
    where: {
      optionCode,
      level: "USER",
      username,
    },
  });

  if (userLevel) return userLevel.value;

  // 2️⃣ Fallback to SITE level
  const siteLevel = await prisma.profileOption.findFirst({
    where: {
      optionCode,
      level: "SITE",
    },
  });

  return siteLevel ? siteLevel.value : null;
};