#!/usr/bin/env bash
# ✅ PRISMA SINGLETON MIGRATION SCRIPT
# Run from your Backend/ directory:
#   bash prisma-migrate.sh
#
# What it does:
#   Replaces "import { PrismaClient } from "@prisma/client"; const prisma = new PrismaClient();"
#   with:    "import prisma from "../lib/prisma.js";"
#   in all controller files

BACKEND_DIR="$(pwd)"
CONTROLLERS_DIR="$BACKEND_DIR/src/controllers"
SERVICES_DIR="$BACKEND_DIR/src/services"
ROUTES_DIR="$BACKEND_DIR/src/routes"

echo "🔧 Migrating Prisma to singleton pattern..."
echo "Backend dir: $BACKEND_DIR"

migrate_file() {
  local file="$1"
  local rel_path="${file#$BACKEND_DIR/}"
  
  # Determine correct relative path from the file to lib/prisma.js
  local depth=$(echo "$rel_path" | tr -cd '/' | wc -c)
  local prefix=""
  for i in $(seq 1 $depth); do
    prefix="../$prefix"
  done
  local import_path="${prefix}lib/prisma.js"
  
  # Check if file uses new PrismaClient
  if grep -q "new PrismaClient()" "$file"; then
    # Remove the old import + instantiation lines
    sed -i "s|import { PrismaClient } from \"@prisma/client\";\r||g" "$file"
    sed -i "s|import { PrismaClient } from '@prisma/client';\r||g" "$file"
    sed -i "s|import { PrismaClient } from \"@prisma/client\";\n||g" "$file"
    sed -i '/^import { PrismaClient } from "@prisma\/client";$/d' "$file"
    sed -i "/^import { PrismaClient } from '@prisma\/client';$/d" "$file"
    sed -i '/^const prisma = new PrismaClient();$/d' "$file"
    sed -i '/^const prisma = new PrismaClient({/,/^});$/d' "$file"
    
    # Add singleton import at top (after any existing imports)
    # Check if import already exists
    if ! grep -q "from.*lib/prisma" "$file"; then
      sed -i "1s|^|import prisma from \"${import_path}\";\n|" "$file"
    fi
    
    echo "  ✅ Migrated: $rel_path"
  else
    echo "  ⏭️  Skip (already clean): $rel_path"
  fi
}

# Migrate all controllers
for f in "$CONTROLLERS_DIR"/**/*.js "$CONTROLLERS_DIR"/*.js; do
  [ -f "$f" ] && migrate_file "$f"
done

# Migrate services that use PrismaClient
for f in "$SERVICES_DIR"/*.js; do
  [ -f "$f" ] && migrate_file "$f"
done

# Migrate route files that use PrismaClient directly
for f in "$ROUTES_DIR"/*.js; do
  [ -f "$f" ] && migrate_file "$f"
done

echo ""
echo "✅ Migration complete!"
echo ""
echo "⚠️  MANUAL STEPS REQUIRED:"
echo "1. Add to .env:"
echo "   DATABASE_URL=\"postgresql://...?pgbouncer=true&connection_limit=1\""
echo "   DIRECT_URL=\"postgresql://...\"  (for migrations only)"
echo ""
echo "2. Verify lib/prisma.js exists:"
echo "   cat src/lib/prisma.js"
echo ""
echo "3. Restart server: npm run dev"
