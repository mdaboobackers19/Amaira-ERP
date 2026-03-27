import { PrismaClient, UserBranchPermission } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Enterprise Seeding Started...");

  // -------------------------
  // CLEAR DB
  // -------------------------
	
	
	await prisma.returnItem.deleteMany();
	await prisma.return.deleteMany();
	await prisma.saleItem.deleteMany();
	await prisma.sale.deleteMany();
	
	await prisma.branchStock.deleteMany();
	await prisma.productVariant.deleteMany();
	await prisma.product.deleteMany();
	
	await prisma.category.deleteMany();
	await prisma.brand.deleteMany();
	
	// 🔥 IMPORTANT: DELETE RELATION TABLE FIRST
	await prisma.userBranch.deleteMany(); // ✅ ADD THIS
	
	await prisma.user.deleteMany();
	await prisma.branch.deleteMany();
	
	await prisma.companyProfile.deleteMany();

  // -------------------------
  // COMPANY
  // -------------------------
  const company = await prisma.companyProfile.create({
    data: {
      name: "Amaira",
      address: "Tambaram, Chennai",
      city: "Chennai",
      state: "Tamil Nadu",
      pincode: "600073",
      gstNumber: "33ABCDE1234F1Z5",
    },
  });

  // -------------------------
  // BRANCH
  // -------------------------
  const chennai = await prisma.branch.create({
    data: {
      name: "Tambaram Branch",
      code: "TBM",
      address: "Tambaram",
      city: "Chennai",
      state: "Tamil Nadu",
    },
  });

  const trichy = await prisma.branch.create({
    data: {
      name: "Trichy Branch",
      code: "TRY",
      address: "Vayaloor Road",
      city: "Trichy",
      state: "Tamil Nadu",
    },
  });

  // -------------------------
  // USERS
  // -------------------------
  const hashedPassword = await bcrypt.hash("Welcome@123", 10);

  // -------------------------
  // USERS (FINAL FIXED)
  // -------------------------
	const PERMISSIONS = {
	OWNER: UserBranchPermission.FULL,
	CASHIER: UserBranchPermission.VIEW_ONLY,
	INVENTORY: UserBranchPermission.STOCK_ONLY,
	};
	
	const owner = await prisma.user.create({
	data: {
		employeeId: "OWN000001",
		firstName: "Mohamed",
		lastName: "Aboobacker",
		email: "mdaboobacker.s@gmail.com",
		password: hashedPassword,
		role: "OWNER",
	
		userBranches: {
		create: [
			{
			permission: PERMISSIONS.OWNER,
			branch: { connect: { id: chennai.id } },
			},
			{
			permission: PERMISSIONS.OWNER,
			branch: { connect: { id: trichy.id } },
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
	
		userBranches: {
		create: [
			{
			permission: PERMISSIONS.CASHIER,
			branch: { connect: { id: chennai.id } },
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
	
		userBranches: {
		create: [
			{
			permission: PERMISSIONS.INVENTORY,
			branch: { connect: { id: trichy.id } },
			},
		],
		},
	},
	});
  // -------------------------
  // BRANDS
  // -------------------------
  const brands = await prisma.brand.createMany({
    data: [
      { name: "Amaira", brandCode: "AMA" },
      { name: "Veilora", brandCode: "VEI" },
      { name: "Azwaara", brandCode: "AZW" },
    ],
  });

  const allBrands = await prisma.brand.findMany();

  // -------------------------
  // CATEGORIES
  // -------------------------
  await prisma.category.createMany({
    data: [
      { name: "Abaya", level: 3 },
      { name: "Hijab", level: 3 },
      { name: "Burkha", level: 3 },
    ],
  });

  const allCategories = await prisma.category.findMany();

  // -------------------------
  // PRODUCTS
  // -------------------------
  const products = [];

  for (let i = 0; i < 5; i++) {
    const p = await prisma.product.create({
      data: {
        name: `Premium Wear ${i + 1}`,
        brandId: allBrands[i % allBrands.length].id,
        categoryId: allCategories[i % allCategories.length].id,
      },
    });
    products.push(p);
  }

  // -------------------------
  // VARIANTS + STOCK
  // -------------------------
  const sizes = ["S", "M", "L", "XL"];
  const colors = ["Black", "Navy", "Maroon", "Beige"];
  const variants = [];

  for (let p = 0; p < products.length; p++) {
    for (let i = 0; i < sizes.length; i++) {
      for (let j = 0; j < colors.length; j++) {
        const variant = await prisma.productVariant.create({
          data: {
            productId: products[p].id,
            size: sizes[i],
            color: colors[j],
            costPrice: 400,
            sellingPrice: 1200,
            barcode: `BAR-${p}${i}${j}${Date.now()}`,
          },
        });

        variants.push(variant);

        await prisma.branchStock.createMany({
          data: [
            { branchId: chennai.id, variantId: variant.id, stockQty: 50 },
            { branchId: trichy.id, variantId: variant.id, stockQty: 30 },
          ],
        });
      }
    }
  }

  // -------------------------
  // SALES (10+)
  // -------------------------
  for (let i = 0; i < 12; i++) {
    const variant = variants[i % variants.length];

	await prisma.sale.create({
	data: {
		branchId: i % 2 === 0 ? chennai.id : trichy.id,
		invoiceNo: `INV-${i + 1}`,
		saleType: "ONLINE",
		customerName: `Customer ${i}`,
		mobileNumber: "9876543210",
	
		subTotal: 1200,
		totalAmount: 1344, // includes GST
	
		platform: OnlinePlatform.AMAZON_IN, 
	
		items: {
		create: [
			{
			variantId: variant.id,
			quantity: 1,
			price: 1200,
			gstPercent: 12,
			gstAmount: 144, // ✅ CORRECT PLACE
			finalAmount: 1344,
			},
		],
		},
	},
	});
  }
  
  
  // -------------------------
  // offers
  // -------------------------
  
  await prisma.offer.createMany({
  data: [
    // ✅ CATEGORY (5%)
    {
      name: "5% Category Offer 1",
      type: "CATEGORY_LEVEL",
      discountType: "PERCENTAGE",
      value: 5,
      categoryId: categories[0]?.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    {
      name: "5% Category Offer 2",
      type: "CATEGORY_LEVEL",
      discountType: "PERCENTAGE",
      value: 5,
      categoryId: categories[1]?.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },

    // ✅ PRODUCT (10%)
    {
      name: "10% Product Offer 1",
      type: "PRODUCT_LEVEL",
      discountType: "PERCENTAGE",
      value: 10,
      productId: products[0]?.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    {
      name: "10% Product Offer 2",
      type: "PRODUCT_LEVEL",
      discountType: "PERCENTAGE",
      value: 10,
      productId: products[1]?.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },

    // ✅ VARIANT (20%, 30%)
    {
      name: "20% Variant Offer",
      type: "VARIANT_LEVEL",
      discountType: "PERCENTAGE",
      value: 20,
      variantId: variants[0]?.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    {
      name: "30% Variant Offer",
      type: "VARIANT_LEVEL",
      discountType: "PERCENTAGE",
      value: 30,
      variantId: variants[1]?.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  ],
})

  // -------------------------
  // RETURNS
  // -------------------------
  for (let i = 0; i < 5; i++) {
    await prisma.return.create({
      data: {
        branchId: chennai.id,
        returnType: "CUSTOMER_RETURN",
        reason: "Size Issue",
        items: {
          create: [
            {
              variantId: variants[i].id,
              quantity: 1,
              refundAmount: 1200,
            },
          ],
        },
      },
    });
  }
  


  /* ================= PROFILE OPTIONS ================= */

  const options = [
    {
      code: "AUTO_LOGOUT_ENABLED",
      label: "Enable Auto Logout",
      description: "Enable or disable auto logout globally",
      type: "BOOLEAN",
      defaultValue: "YES"
    },
    {
      code: "AUTO_LOGOUT_TIMEOUT",
      label: "Auto Logout Timeout",
      description: "Auto logout timeout in minutes",
      type: "NUMBER",
      defaultValue: "30",
      min: 5,
      max: 60
    },
    {
      code: "STOCK_AUTO_APPROVE",
      label: "Auto Approve Stock",
      description: "Automatically approve stock entries",
      type: "BOOLEAN",
      defaultValue: "NO"
    },
    {
      code: "MAX_DISCOUNT_PERCENT",
      label: "Max Discount %",
      description: "Maximum discount allowed in billing",
      type: "NUMBER",
      defaultValue: "10",
      min: 0,
      max: 100
    }
  ];

  for (const opt of options) {
    await prisma.profileOption.upsert({
      where: { code: opt.code },
      update: {},
      create: opt
    });
  }

  /* ================= SITE DEFAULT VALUES ================= */

  const siteValues = [
    { optionCode: "AUTO_LOGOUT_ENABLED", value: "YES" },
    { optionCode: "AUTO_LOGOUT_TIMEOUT", value: "30" },
    { optionCode: "STOCK_AUTO_APPROVE", value: "NO" },
    { optionCode: "MAX_DISCOUNT_PERCENT", value: "10" }
  ];

  for (const val of siteValues) {
    await prisma.profileOptionValue.upsert({
      where: {
        unique_option_scope: {
          optionCode: val.optionCode,
          level: "SITE",
          username: null
        }
      },
      update: {},
      create: {
        optionCode: val.optionCode,
        level: "SITE",
        username: null,
        value: val.value
      }
    });
  }

  console.log("✅ Profile Options Seeded");


  console.log("✅ FULL ERP SEED READY");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());