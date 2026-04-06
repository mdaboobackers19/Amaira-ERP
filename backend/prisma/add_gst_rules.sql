-- ════════════════════════════════════════════════════════
-- ADD THIS TO: prisma/schema.prisma
-- ════════════════════════════════════════════════════════

model GstRule {
  id            String    @id @default(uuid())
  name          String
  minPrice      Float?    // null = no lower bound
  maxPrice      Float?    // null = no upper bound
  gstPercent    Float     // e.g. 5, 12, 18
  hsnCode       String?   // optional HSN filter
  priority      Int       @default(10) // lower = evaluated first
  isActive      Boolean   @default(true)
  effectiveFrom DateTime  @default(now())
  effectiveTo   DateTime? // null = no expiry
  createdAt     DateTime  @default(now())
}

-- ════════════════════════════════════════════════════════
-- SQL MIGRATION (run this manually or via prisma migrate)
-- File: prisma/migrations/YYYYMMDD_add_gst_rules/migration.sql
-- ════════════════════════════════════════════════════════

CREATE TABLE "GstRule" (
    "id"            TEXT NOT NULL,
    "name"          TEXT NOT NULL,
    "minPrice"      DOUBLE PRECISION,
    "maxPrice"      DOUBLE PRECISION,
    "gstPercent"    DOUBLE PRECISION NOT NULL,
    "hsnCode"       TEXT,
    "priority"      INTEGER NOT NULL DEFAULT 10,
    "isActive"      BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo"   TIMESTAMP(3),
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GstRule_pkey" PRIMARY KEY ("id")
);

-- ── Seed with March 2026 statutory defaults ──────────────
INSERT INTO "GstRule" ("id","name","minPrice","maxPrice","gstPercent","priority","isActive","effectiveFrom")
VALUES
  (gen_random_uuid(), 'Apparel ≤ ₹2500 (5%)',  0,    2500, 5,  1, true, '2026-03-01'),
  (gen_random_uuid(), 'Apparel > ₹2500 (18%)', 2500, NULL, 18, 2, true, '2026-03-01');

-- ════════════════════════════════════════════════════════
-- HOW TO ADD TO server.js:
-- ════════════════════════════════════════════════════════
-- import gstRulesRoutes from "./routes/gstRules.routes.js";
-- app.use("/api/gst", gstRulesRoutes);
-- ════════════════════════════════════════════════════════
