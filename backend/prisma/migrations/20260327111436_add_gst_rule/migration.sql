-- CreateTable
CREATE TABLE "GstRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minPrice" DOUBLE PRECISION,
    "maxPrice" DOUBLE PRECISION,
    "gstPercent" DOUBLE PRECISION NOT NULL,
    "hsnCode" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 10,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GstRule_pkey" PRIMARY KEY ("id")
);
