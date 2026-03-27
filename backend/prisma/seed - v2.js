import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Enterprise Seeding Started...");

  // Clear old data (Optional - use carefully)
  await prisma.returnItem.deleteMany();
  await prisma.return.deleteMany();
  await prisma.saleItem.deleteMany();
  await prisma.sale.deleteMany();
  await prisma.branchStock.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.user.deleteMany();
  await prisma.branch.deleteMany();
  await prisma.companyProfile.deleteMany();

  // -------------------------
  // Company
  // -------------------------
  const company = await prisma.companyProfile.create({
    data: {
      name: "Amaira",
      address: "Bhavananthiyar 7th Street, Kamarajapuram, Tambaram",
      city: "Chennai",
      state: "Tamil Nadu",
      pincode: "600073",
      gstNumber: "33ABCDE1234F1Z5",
    },
  });

  // -------------------------
  // Branch
  // -------------------------
  const chennai = await prisma.branch.create({
    data: {
      name: "Tambaram Branch",
      code: "TBM",
	  address: "Bhavananthiyar 7th Street, Kamarajapuram, Tambaram"
      city: "Chennai",
      state: "Tamil Nadu",
    },
  });

  const trichy = await prisma.branch.create({
    data: {
      name: "Trichy Branch",
      code: "TRY",
	  address: "Second Main road, Srinivasanagar, Vayaloor road"
      city: "Trichy",
      state: "Tamil Nadu",
    },
  });

  // -------------------------
  // Users
  // -------------------------
  const hashedPassword = await bcrypt.hash("Welcome@123", 10);

  // -------------------------
  // Users (UPDATED)
  // -------------------------

	const owner = await prisma.user.create({
	data: {
		employeeId: "OWN000001",
		firstName: "Mohamed",
		lastName: "Aboobacker",
		email: "mdaboobacker.s@gmail.com",
		password: hashedPassword,
		role: "OWNER",
	
		// ✅ OWNER → MULTIPLE BRANCHES
		userBranches: {
		create: [
			{
			branch: {
				connect: { id: chennai.id },
			},
			},
			{
			branch: {
				connect: { id: trichy.id },
			},
			},
		],
		},
	},
	});
	
	const cashier = await prisma.user.create({
	data: {
		employeeId: "CAS000002",
		firstName: "Azraa",
		lastName: "Fathima",
		email: "cashier@amaira.com",
		password: hashedPassword,
		role: "CASHIER",
	
		managerId: owner.id,
	
		// ✅ Single branch
		userBranches: {
		create: [
			{
			branch: {
				connect: { id: chennai.id },
			},
			},
		],
		},
	},
	});
	
	const inventory = await prisma.user.create({
	data: {
		employeeId: "INV000003",
		firstName: "Inventory",
		lastName: "Manager",
		email: "inventory@amaira.com",
		password: hashedPassword,
		role: "INVENTORY",
	
		managerId: owner.id,
	
		// ✅ Single branch
		userBranches: {
		create: [
			{
			branch: {
				connect: { id: trichy.id },
			},
			},
		],
		},
	},
	});

  // -------------------------
  // Brand
  // -------------------------
  const brand = await prisma.brand.create({
    data: {
      name: "Amaira",
      brandCode: "AMA",
    },
  });

  // -------------------------
  // Category (Level 3 only simple)
  // -------------------------
  const category = await prisma.category.create({
    data: {
      name: "Abaya",
      level: 3,
    },
  });

  // -------------------------
  // Products + Variants
  // -------------------------
  const product = await prisma.product.create({
    data: {
      name: "Premium Black Abaya",
      brandId: brand.id,
      categoryId: category.id,
    },
  });

  const sizes = ["S", "M", "L"];
  const colors = ["Black", "Navy"];

  const variants = [];

  for (let i = 0; i < sizes.length; i++) {
    for (let j = 0; j < colors.length; j++) {
      const barcode = `A-AMA-26${String(i * 10 + j + 1).padStart(4, "0")}`;

      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id,
          size: sizes[i],
          color: colors[j],
          costPrice: 500,
          sellingPrice: 1200,
          barcode,
        },
      });

      variants.push(variant);

      await prisma.branchStock.create({
        data: {
          branchId: chennai.id,
          variantId: variant.id,
          stockQty: 50,
        },
      });
    }
  }

  // -------------------------
  // Create Some Online Sales
  // -------------------------
  for (let i = 0; i < 10; i++) {
    const variant = variants[i % variants.length];

    await prisma.sale.create({
      data: {
        branchId: chennai.id,
        invoiceNo: `INV-26${String(i + 1).padStart(5, "0")}`,
        saleType: "ONLINE",
        customerName: `Online Customer ${i}`,
        mobileNumber: "9876543210",
        subTotal: 1200,
        totalAmount: 1200,
        platform: "AMAZON_IN",
        platformOrderId: `AMZ-${i}`,
        items: {
          create: [
            {
              variantId: variant.id,
              quantity: 1,
              price: 1200,
              gstPercent: 12,
              gstAmount: 144,
              finalAmount: 1200,
            },
          ],
        },
      },
    });
  }

  console.log("✅ Enterprise Seed Completed");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });