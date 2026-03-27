import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export const logAudit = async ({
  user,
  action,
  entity,
  entityId,
  oldData = null,
  newData = null,
  branchId = null,
  ipAddress = null
}) => {
  try {
    await prisma.auditLog.create({
      data: {
        userId: user?.id || null,
        userEmail: user?.email || null,
        action,
        entity,
        entityId,
        oldData,
        newData,
        branchId,
        ipAddress
      }
    });
  } catch (error) {
    console.error("Audit Log Failed:", error);
  }
};