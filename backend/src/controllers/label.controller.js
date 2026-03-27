import { PrismaClient } from "@prisma/client";
import PDFDocument from "pdfkit";
import bwipjs from "bwip-js";

const prisma = new PrismaClient();

export const printSingleLabel = async (req, res) => {
  try {

    const { variantId, branchId } = req.query;

    const stock = await prisma.branchStock.findUnique({
      where: {
        branchId_variantId: {
          branchId,
          variantId,
        },
      },
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!stock)
      return res.status(404).json({
        message: "Stock not found",
      });

    const variant = stock.variant;

    const doc = new PDFDocument({
      size: [113.38, 113.38], // 40mm x 40mm
      margin: 5,
    });

    res.setHeader(
      "Content-Type",
      "application/pdf"
    );

    res.setHeader(
      "Content-Disposition",
      "inline; filename=label.pdf"
    );

    doc.pipe(res);

    // ========================
    // HEADER
    // ========================

    doc.fontSize(8).text("AMAIRA", {
      align: "center",
    });

    doc.moveDown(0.3);

    doc.fontSize(7).text(
      variant.product.name,
      { align: "center" }
    );

    doc.fontSize(6).text(
      `${variant.size} | ${variant.color}`,
      { align: "center" }
    );

    doc.moveDown(0.5);

    doc.fontSize(7).text(
      `Cost: ₹${variant.costPrice}`,
      { align: "center" }
    );

    doc.moveDown(0.5);

    // ========================
    // BARCODE
    // ========================

    const barcodeBuffer = await bwipjs.toBuffer({
      bcid: "code128",
      text: variant.barcode,
      scale: 2,
      height: 10,
      includetext: false,
    });

    doc.image(barcodeBuffer, {
      fit: [90, 30],
      align: "center",
    });

    doc.moveDown(0.3);

    doc.fontSize(6).text(
      variant.barcode,
      { align: "center" }
    );

    doc.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Label print failed",
    });
  }
};
import { bulkLabelSchema } from "../validators/label.validator.js";

export const printBulkLabels = async (req, res) => {
  try {

    const parsed = bulkLabelSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.format(),
      });
    }

    const { branchId, items } = parsed.data;

    const doc = new PDFDocument({
      size: [113.38, 113.38], // 40mm
      margin: 5,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      "inline; filename=labels.pdf"
    );

    doc.pipe(res);

    for (const item of items) {

      const stock = await prisma.branchStock.findUnique({
        where: {
          branchId_variantId: {
            branchId,
            variantId: item.variantId,
          },
        },
        include: {
          variant: {
            include: {
              product: true,
            },
          },
        },
      });

      if (!stock)
        continue;

      const variant = stock.variant;

      for (let i = 0; i < item.quantity; i++) {

        doc.fontSize(8).text("AMAIRA", {
          align: "center",
        });

        doc.fontSize(7).text(
          variant.product.name,
          { align: "center" }
        );

        doc.fontSize(6).text(
          `${variant.size} | ${variant.color}`,
          { align: "center" }
        );

        doc.fontSize(7).text(
          `Cost: ₹${variant.costPrice}`,
          { align: "center" }
        );

        const barcodeBuffer = await bwipjs.toBuffer({
          bcid: "code128",
          text: variant.barcode,
          scale: 2,
          height: 10,
          includetext: false,
        });

        doc.image(barcodeBuffer, {
          fit: [90, 30],
          align: "center",
        });

        doc.fontSize(6).text(
          variant.barcode,
          { align: "center" }
        );

        doc.addPage();
      }
    }

    doc.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Smart bulk label print failed",
    });
  }
};