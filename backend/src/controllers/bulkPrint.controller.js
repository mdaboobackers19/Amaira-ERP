import { PrismaClient } from "@prisma/client";
import PDFDocument from "pdfkit";

const prisma = new PrismaClient();

export const bulkThermalPrint = async (req, res) => {
  try {

    const { branchId } = req.query;

    const sales = await prisma.sale.findMany({
      where: {
        branchId,
        saleType: "ONLINE",
        paymentStatus: "COMPLETED",
        isPrinted: false,
      },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
        payments: true,
      },
      orderBy: {
        saleDate: "asc",
      },
    });

    if (!sales.length) {
      return res.status(400).json({
        message: "No online orders to print",
      });
    }

    const doc = new PDFDocument({
      size: [226, 800], // 80mm width
      margin: 10,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      "inline; filename=bulk-online-invoices.pdf"
    );

    doc.pipe(res);

    for (const sale of sales) {

      doc.fontSize(12).text("AMAIRA", { align: "center" });
      doc.fontSize(8).text("Elegance in Every Thread", {
        align: "center",
      });

      doc.moveDown(0.5);

      doc.fontSize(8).text(`Invoice: ${sale.invoiceNo}`);
      doc.text(`Platform: ${sale.platform}`);
      doc.text(`Order ID: ${sale.platformOrderId || "-"}`);
      doc.text(`Customer: ${sale.customerName}`);
      doc.text(`Mobile: ${sale.mobileNumber}`);
      doc.moveDown(0.5);

      doc.text("--------------------------------");

      sale.items.forEach((item) => {
        doc.text(
          `${item.variant.product.name}`
        );
        doc.text(
          `${item.variant.size} | ${item.variant.color}`
        );
        doc.text(
          `Qty: ${item.quantity}  ₹${item.finalAmount}`
        );
        doc.moveDown(0.3);
      });

      doc.text("--------------------------------");

      doc.text(`Total: ₹${sale.totalAmount}`);

      doc.moveDown(1);
      doc.text("Thank you ❤️", { align: "center" });

      doc.addPage();
    }

    doc.end();

    // Mark printed AFTER streaming
    await prisma.sale.updateMany({
      where: {
        id: {
          in: sales.map((s) => s.id),
        },
      },
      data: {
        isPrinted: true,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Bulk print failed",
    });
  }
};