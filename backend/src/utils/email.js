// ✅ FIXED: backend/src/utils/email.js
// Uses Gmail App Password (not OAuth) — works directly with nodemailer
// Features:
//   sendEmail(to, subject, html)          — generic
//   sendInvoiceEmail(sale, company, filePath) — invoice with PDF attachment
//   sendApprovalRequestEmail(opts)         — stock/transfer approval request
//   sendApprovalResultEmail(opts)          — approval granted/rejected

import nodemailer from "nodemailer";
import fs from "fs";
import path from "path";

/* ── Transporter — Gmail App Password ──────────────────────
   .env must have:
     EMAIL_USER=mdaboobackers19@gmail.com
     EMAIL_PASS=rhazcubhamtqanhq     ← Gmail App Password (16 chars, no spaces)
   NOTE: Do NOT use EMAIL_HOST / EMAIL_PORT — Gmail uses service: 'gmail'
────────────────────────────────────────────────────────── */
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const FROM = `"Amaira ERP" <${process.env.EMAIL_USER}>`;

/* ── Generic send ─────────────────────────────────────────── */
export const sendEmail = async (to, subject, html, attachments = []) => {
  if (!to || !process.env.EMAIL_USER) return;
  try {
    await transporter.sendMail({ from: FROM, to, subject, html, attachments });
    console.log(`✅ Email sent → ${to} [${subject}]`);
  } catch (err) {
    console.error("Email send failed:", err.message);
  }
};

/* ── Invoice email ───────────────────────────────────────────
   Attaches PDF if filePath is provided and file exists
────────────────────────────────────────────────────────── */
export const sendInvoiceEmail = async (sale, company, filePath = null) => {
  if (!sale?.mobileNumber && !sale?.email) return;
  const to = sale.email || null;
  if (!to) return;

  const compName = company?.name || "Amaira";
  const fmtINR   = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

  const attachments = [];
  if (filePath && fs.existsSync(filePath)) {
    attachments.push({
      filename: path.basename(filePath),
      path:     filePath,
      contentType: "application/pdf",
    });
  }

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;background:#f7f9fc;padding:24px;border-radius:12px;">
      <div style="background:linear-gradient(135deg,#006a6a,#8523dd);padding:24px;border-radius:8px;margin-bottom:24px;text-align:center;">
        <h1 style="color:#fff;margin:0;font-size:24px;">${compName}</h1>
        <p style="color:rgba(255,255,255,0.8);margin:4px 0 0;">Tax Invoice</p>
      </div>

      <div style="background:#fff;border-radius:8px;padding:20px;margin-bottom:16px;">
        <p style="color:#596065;font-size:14px;">Dear <strong style="color:#1a2332;">${sale.customerName}</strong>,</p>
        <p style="color:#596065;font-size:14px;">Thank you for your purchase. Please find your invoice details below.</p>
        <table style="width:100%;margin:16px 0;border-collapse:collapse;">
          <tr style="background:#f1f4f7;">
            <td style="padding:8px 12px;font-size:12px;color:#596065;font-weight:600;">Invoice No</td>
            <td style="padding:8px 12px;font-size:12px;color:#1a2332;font-weight:700;">${sale.invoiceNo}</td>
          </tr>
          <tr>
            <td style="padding:8px 12px;font-size:12px;color:#596065;">Date</td>
            <td style="padding:8px 12px;font-size:12px;color:#1a2332;">
              ${new Date(sale.saleDate || sale.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
            </td>
          </tr>
          <tr style="background:#f1f4f7;">
            <td style="padding:8px 12px;font-size:12px;color:#596065;">Amount</td>
            <td style="padding:8px 12px;font-size:13px;color:#006a6a;font-weight:700;">${fmtINR(sale.totalAmount)}</td>
          </tr>
        </table>
        ${filePath ? '<p style="color:#596065;font-size:13px;">📎 Your invoice PDF is attached.</p>' : ''}
      </div>

      <div style="text-align:center;padding:16px;color:#acb3b8;font-size:11px;">
        ${compName} · ${company?.address || ""} · ${company?.city || ""}
        ${company?.gstNumber ? `<br/>GSTIN: ${company.gstNumber}` : ""}
      </div>
    </div>`;

  await sendEmail(to, `Invoice ${sale.invoiceNo} — ${compName}`, html, attachments);
};

/* ── Approval request email ──────────────────────────────────
   Sent to OWNER when INVENTORY user creates a stock entry
   opts: { ownerEmail, requesterName, type, description, approvalLink }
────────────────────────────────────────────────────────── */
export const sendApprovalRequestEmail = async ({
  ownerEmail,
  requesterName,
  type,            // "Stock Entry" | "Stock Transfer"
  description,     // e.g. "50 units of Blue Saree"
  approvalLink,    // e.g. https://erp.amaira.com/stock?approve=abc123  (valid 4 days)
}) => {
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;background:#f7f9fc;padding:24px;border-radius:12px;">
      <div style="background:linear-gradient(135deg,#006a6a,#007575);padding:20px;border-radius:8px;margin-bottom:20px;">
        <h2 style="color:#fff;margin:0;font-size:18px;">⏳ ${type} Approval Required</h2>
      </div>
      <div style="background:#fff;border-radius:8px;padding:20px;margin-bottom:16px;">
        <p style="color:#596065;font-size:14px;">
          <strong style="color:#1a2332;">${requesterName}</strong> has submitted a ${type} request that requires your approval.
        </p>
        <div style="background:#f1f4f7;border-radius:6px;padding:12px;margin:12px 0;">
          <p style="margin:0;color:#1a2332;font-size:13px;font-weight:600;">${description}</p>
        </div>
        <p style="color:#8523dd;font-size:12px;">⚠️ This approval link is valid for 4 days.</p>
        <a href="${approvalLink}"
           style="display:inline-block;background:linear-gradient(135deg,#006a6a,#8523dd);color:#fff;
                  text-decoration:none;padding:12px 28px;border-radius:8px;font-size:14px;
                  font-weight:600;margin-top:12px;">
          Review &amp; Approve →
        </a>
      </div>
      <p style="color:#acb3b8;font-size:11px;text-align:center;">
        Amaira ERP · Do not share this link
      </p>
    </div>`;

  await sendEmail(ownerEmail, `[Action Required] ${type} — Amaira ERP`, html);
};

/* ── Approval result email ───────────────────────────────────
   Sent back to the requester once owner approves/rejects
   opts: { requesterEmail, requesterName, type, description, status, reason }
────────────────────────────────────────────────────────── */
export const sendApprovalResultEmail = async ({
  requesterEmail,
  requesterName,
  type,
  description,
  status,   // "APPROVED" | "REJECTED"
  reason,
}) => {
  const isApproved = status === "APPROVED";
  const icon       = isApproved ? "✅" : "❌";
  const color      = isApproved ? "#006a6a" : "#ac3434";

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;background:#f7f9fc;padding:24px;border-radius:12px;">
      <div style="background:${color};padding:20px;border-radius:8px;margin-bottom:20px;">
        <h2 style="color:#fff;margin:0;font-size:18px;">${icon} ${type} ${status}</h2>
      </div>
      <div style="background:#fff;border-radius:8px;padding:20px;">
        <p style="color:#596065;font-size:14px;">Hi <strong style="color:#1a2332;">${requesterName}</strong>,</p>
        <p style="color:#596065;font-size:14px;">Your ${type} request has been <strong style="color:${color};">${status.toLowerCase()}</strong>.</p>
        <div style="background:#f1f4f7;border-radius:6px;padding:12px;margin:12px 0;">
          <p style="margin:0;color:#1a2332;font-size:13px;">${description}</p>
        </div>
        ${reason ? `<p style="color:#596065;font-size:13px;">Reason: <em>${reason}</em></p>` : ""}
      </div>
    </div>`;

  await sendEmail(requesterEmail, `${icon} ${type} ${status} — Amaira ERP`, html);
};
