import pkg from "@prisma/client";
import bcrypt from "bcryptjs";

const { PrismaClient } = pkg;
const prisma = new PrismaClient();

async function main() {
  
  console.log("🌱 Seeding database...");

  //const ownerPassword = await bcrypt.hash("owner123", 10);
  //const cashierPassword = await bcrypt.hash("cashier123", 10);
  const hashedPassword = await bcrypt.hash("Welcome@123", 10);

  await prisma.user.createMany({
    data: [
      {
        employeeId: "OWN000001",
        firstName: "Mohamed",
        lastName: "Aboobacker",
        email: "mdaboobacker.s@gmail.com",
        password: hashedPassword,
        role: "OWNER",
      },
      {
        employeeId: "CAS000002",
        firstName: "Azraa",
        lastName: "Fathima",
        email: "azufathima@gmail.com",
        password: hashedPassword,
        role: "CASHIER",
      },
      {
        employeeId: "AMA000003",
        firstName: "AMAIRA",
        lastName: "FATHIMA",
        email: "nasihafathima.ma@gmail.com",
        password: hashedPassword,
        role: "INVENTORY",
      },
    ],
  });

  console.log("✅ Users seeded successfully");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });