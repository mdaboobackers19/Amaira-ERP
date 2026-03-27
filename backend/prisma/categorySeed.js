import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {

  // MAIN
  const women = await prisma.category.create({
    data: { name: "Women", level: 1 }
  });

  const men = await prisma.category.create({
    data: { name: "Men", level: 1 }
  });

  const kids = await prisma.category.create({
    data: { name: "Kids", level: 1 }
  });

  // SUB
  const ethnic = await prisma.category.create({
    data: { name: "Ethnic", level: 2, parentId: women.id }
  });

  const modest = await prisma.category.create({
    data: { name: "Modest", level: 2, parentId: women.id }
  });

  const formalMen = await prisma.category.create({
    data: { name: "Formal", level: 2, parentId: men.id }
  });

  // PRODUCT TYPES
  await prisma.category.createMany({
    data: [
      { name: "Kurti", level: 3, parentId: ethnic.id },
      { name: "Saree", level: 3, parentId: ethnic.id },
      { name: "Abaya", level: 3, parentId: ethnic.id },
      { name: "Hijab", level: 3, parentId: modest.id },
      { name: "Shirt", level: 3, parentId: formalMen.id },
      { name: "Kids Wear", level: 3, parentId: kids.id },
      { name: "Nightwear", level: 3, parentId: women.id },
      { name: "Accessories", level: 3, parentId: women.id },
    ],
  });

  console.log("Category Seed Completed");
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());