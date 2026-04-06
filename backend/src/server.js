import http from "http";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import session from "express-session";
import { initSocket } from "./socket/socket.js";


import authRoutes from "./routes/auth.routes.js";
import testRoutes from "./routes/test.routes.js";
import userRoutes from "./routes/user.routes.js";
import bulkRoutes from "./routes/bulk.routes.js";
import labelRoutes from "./routes/label.routes.js";
import companyRoutes from "./routes/company.routes.js";
import notificationRoutes from "./routes/notification.routes.js";

import brandRoutes from "./routes/brand.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import variantRoutes from "./routes/variant.routes.js";
import saleRoutes from "./routes/sale.routes.js";
import returnRoutes from "./routes/return.routes.js";
import invoiceRoutes from "./routes/invoice.routes.js";

import offerRoutes from "./routes/offer.routes.js";
import reportRoutes from "./routes/report.routes.js";

import gstRulesRoutes from "./routes/gstRules.routes.js";
import gstRoutes from "./routes/gst.routes.js";
import gstExportRoutes from "./routes/gstExport.routes.js";
import itcRoutes from "./routes/itc.routes.js";
import gstCarryForwardRoutes from "./routes/gstCarryForward.routes.js";
import gstFilingRoutes from "./routes/gstFiling.routes.js";
import gstDashboardRoutes from "./routes/gstDashboard.routes.js";

import plRoutes from "./routes/pl.routes.js";
import expenseRoutes from "./routes/expense.routes.js";
import transferRoutes from "./routes/transfer.routes.js";
import branchDashboardRoutes from "./routes/branchDashboard.routes.js";
import onlineImportRoutes from "./routes/onlineImport.routes.js";
import bulkPrintRoutes from "./routes/bulkPrint.routes.js";
import onlineDashboardRoutes from "./routes/onlineDashboard.routes.js";
import stockRoutes from "./routes/stock.routes.js";

import profileOptionRoutes from "./routes/profileoptions.routes.js";
import auditRoutes from "./routes/audit.routes.js";

import { authenticate } from "./middleware/auth.middleware.js";
import { autoLogoutMiddleware } from "./middleware/autoLogout.middleware.js";
import { attachBranch } from "./middleware/branch.middleware.js";
import { attachProfileOptions } from "./middleware/profileResolver.middleware.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

/* ================= CORE MIDDLEWARE ================= */

app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());

app.use(session({
  secret: process.env.SESSION_SECRET || "amaira-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, httpOnly: true }
}));

/* ================= PUBLIC ROUTES ================= */

app.use("/api/auth", authRoutes);
app.use("/api/test", testRoutes);
app.use("/api/notifications", notificationRoutes);

/* ================= AUTH ================= */

app.use(authenticate);
app.use(autoLogoutMiddleware);
app.use(attachProfileOptions);

/* ================= PROTECTED ROUTES ================= */

app.use("/api/users", userRoutes);
app.use("/api/bulk", bulkRoutes);
app.use("/api/label", labelRoutes);

app.use("/api/products", attachBranch, productRoutes);
app.use("/api/sales", attachBranch, saleRoutes);

app.use("/api/company-profile", companyRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/variants", variantRoutes);
app.use("/api/stock", attachBranch, stockRoutes);
app.use("/api/returns", returnRoutes);
app.use("/api/invoice", invoiceRoutes);
app.use("/api/offers", offerRoutes);
app.use("/api/reports", reportRoutes);

app.use("/api/gst", gstRulesRoutes);
app.use("/api/gst", gstRoutes);
app.use("/api/gst", gstExportRoutes);
app.use("/api/gst", itcRoutes);
app.use("/api/gst", gstCarryForwardRoutes);
app.use("/api/gst", gstFilingRoutes);
app.use("/api/gst", gstDashboardRoutes);

app.use("/api/expense", expenseRoutes);
app.use("/api/branch", branchDashboardRoutes);
app.use("/api/pl", plRoutes);
app.use("/api/transfer", transferRoutes);
app.use("/api/online", onlineImportRoutes);
app.use("/api/print", bulkPrintRoutes);
app.use("/api/online", onlineDashboardRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/profileoptions", profileOptionRoutes);

/* ================= ROOT ================= */

app.get("/", (req, res) => {
  res.send("Amaira ERP Backend Running...");
});

/* ================= ERROR HANDLER ================= */

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Internal Server Error" });
});

/* ================= START SERVER ================= */

const server = http.createServer(app);

initSocket(server);   // ✅ MUST be before listen

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});