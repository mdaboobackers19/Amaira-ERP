#!/usr/bin/env node
/**
 * prisma-singleton-migrate.js
 * Run from Backend/ directory: node prisma-singleton-migrate.js
 *
 * Replaces `import { PrismaClient }` + `const prisma = new PrismaClient()`
 * with    `import prisma from "../lib/prisma.js"`  (or correct relative path)
 * in every .js controller / service / route file.
 */

import fs   from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Directories to scan (relative to Backend/)
const SCAN_DIRS = [
  "src/controllers",
  "src/services",
  "src/routes",
  "src/modules",
  "src/middleware",
];

let migrated = 0, skipped = 0;

function relPath(filePath) {
  const fileDir  = path.dirname(filePath);
  const libPath  = path.join(__dirname, "src/lib/prisma.js");
  let   rel      = path.relative(fileDir, libPath).replace(/\\/g, "/");
  if (!rel.startsWith(".")) rel = "./" + rel;
  return rel;
}

function migrateFile(filePath) {
  let content = fs.readFileSync(filePath, "utf8");

  const hasPrismaImport = /import\s*\{[^}]*PrismaClient[^}]*\}\s*from\s*["']@prisma\/client["']/.test(content);
  const hasNewPrisma    = /const\s+prisma\s*=\s*new\s+PrismaClient\s*\(/.test(content);

  if (!hasPrismaImport && !hasNewPrisma) { skipped++; return; }

  // Already has singleton import?
  if (content.includes('from "../lib/prisma') || content.includes("from '../lib/prisma")) {
    skipped++;
    return;
  }

  const rel = relPath(filePath);

  // Remove old PrismaClient import
  content = content.replace(
    /import\s*\{[^}]*PrismaClient[^}]*\}\s*from\s*["']@prisma\/client["'];\s*\r?\n/g,
    ""
  );

  // Remove `const prisma = new PrismaClient();` (single-line)
  content = content.replace(/const\s+prisma\s*=\s*new\s+PrismaClient\s*\(\);\s*\r?\n/g, "");

  // Remove `const prisma = new PrismaClient({ ... });` (multi-line)
  content = content.replace(/const\s+prisma\s*=\s*new\s+PrismaClient\s*\([\s\S]*?\);\s*\r?\n/g, "");

  // Add singleton import at top (after any existing imports)
  const singletonImport = `import prisma from "${rel}";\n`;
  if (!content.includes(singletonImport)) {
    // Insert before first non-import line
    const lines = content.split("\n");
    let insertAt = 0;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trimStart().startsWith("import ") || lines[i].trimStart().startsWith("//")) {
        insertAt = i + 1;
      } else if (lines[i].trim() !== "") {
        break;
      }
    }
    lines.splice(insertAt, 0, singletonImport.trimEnd());
    content = lines.join("\n");
  }

  fs.writeFileSync(filePath, content, "utf8");
  console.log(`  ✅ Migrated: ${path.relative(__dirname, filePath)}`);
  migrated++;
}

function scanDir(dir) {
  const fullDir = path.join(__dirname, dir);
  if (!fs.existsSync(fullDir)) return;

  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const fullPath = path.join(fullDir, entry.name);
    if (entry.isDirectory()) {
      scanDir(path.relative(__dirname, fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      migrateFile(fullPath);
    }
  }
}

console.log("🔧 Migrating all controllers to Prisma singleton...\n");
for (const dir of SCAN_DIRS) scanDir(dir);

console.log(`\n✅ Done — ${migrated} migrated, ${skipped} skipped`);
console.log("\n⚠️  Add to .env:");
console.log('   DATABASE_URL="postgresql://...?pgbouncer=true&connection_limit=1"');
console.log('   DIRECT_URL="postgresql://..."  # for migrations only');
