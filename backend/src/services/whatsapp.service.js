// ✅ NEW: backend/src/services/whatsapp.service.js
// WhatsApp Business API — ready structure (mock implementation)
// Replace WHATSAPP_TOKEN and WHATSAPP_PHONE_ID in .env to go live
//
// .env vars needed:
//   WHATSAPP_TOKEN=your_meta_access_token
//   WHATSAPP_PHONE_ID=your_phone_number_id
//   WHATSAPP_ENABLED=true
//
// Uses Meta WhatsApp Business API (Cloud API) v18.0
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api

import axios from "axios";

const WA_API_URL = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`;
const WA_TOKEN   = process.env.WHATSAPP_TOKEN;
const WA_ENABLED = process.env.WHATSAPP_ENABLED === "true";

/* ── Format Indian phone numbers ─────────────────────────────
   Input:  "9876543210" or "+919876543210"
   Output: "919876543210"
────────────────────────────────────────────────────────── */
const formatPhone = (phone) => {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length === 12) return digits;
  if (digits.length === 10) return `91${digits}`;
  return digits;
};

/* ── Core send function ───────────────────────────────────── */
const sendWAMessage = async (payload) => {
  if (!WA_ENABLED) {
    console.log("[WhatsApp MOCK]", JSON.stringify(payload, null, 2));
    return { success: true, mock: true };
  }

  try {
    const response = await axios.post(WA_API_URL, payload, {
      headers: {
        Authorization: `Bearer ${WA_TOKEN}`,
        "Content-Type": "application/json",
      },
    });
    console.log(`✅ WhatsApp sent → ${payload.to}`);
    return { success: true, data: response.data };
  } catch (err) {
    console.error("WhatsApp send failed:", err.response?.data || err.message);
    return { success: false, error: err.response?.data };
  }
};

/* ══════════════════════════════════════════════════════════
   PUBLIC API
══════════════════════════════════════════════════════════ */

/* ── Generic text message ─────────────────────────────────── */
export const sendWhatsAppMessage = async (phone, message) => {
  const to = formatPhone(phone);
  if (!to) return { success: false, error: "Invalid phone number" };

  return sendWAMessage({
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: message },
  });
};

/* ── Invoice link message ─────────────────────────────────── */
export const sendInvoiceWhatsApp = async (sale, company, invoiceUrl = null) => {
  const phone = formatPhone(sale.mobileNumber);
  if (!phone) return { success: false, error: "No mobile number on sale" };

  const compName = company?.name || "Amaira";
  const fmtINR   = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

  const message = [
    `🧾 *Invoice from ${compName}*`,
    ``,
    `Invoice No: *${sale.invoiceNo}*`,
    `Customer: ${sale.customerName}`,
    `Amount: *${fmtINR(sale.totalAmount)}*`,
    `Date: ${new Date(sale.saleDate || sale.createdAt).toLocaleDateString("en-IN")}`,
    ``,
    invoiceUrl ? `📄 Download Invoice: ${invoiceUrl}` : `📱 Contact us for your invoice copy.`,
    ``,
    `Thank you for shopping with ${compName}! 🙏`,
  ].join("\n");

  return sendWhatsAppMessage(sale.mobileNumber, message);
};

/* ── Offer / promotion message ────────────────────────────── */
export const sendOfferWhatsApp = async (phone, offer, company) => {
  const to = formatPhone(phone);
  if (!to) return { success: false, error: "Invalid phone number" };

  const compName = company?.name || "Amaira";
  const endDate  = offer.endDate
    ? new Date(offer.endDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    : "soon";

  const discountText = offer.discountType === "PERCENTAGE"
    ? `${offer.value}% OFF`
    : `₹${offer.value} OFF`;

  const message = [
    `🎉 *Exclusive Offer from ${compName}!*`,
    ``,
    `🏷️ *${offer.name}*`,
    offer.description ? offer.description : "",
    ``,
    `💰 Discount: *${discountText}*`,
    `📅 Valid till: ${endDate}`,
    ``,
    `Visit us or call to avail this offer!`,
    ``,
    compName,
  ].filter(Boolean).join("\n");

  return sendWhatsAppMessage(phone, message);
};

/* ── Stock approval request via WhatsApp (to owner) ──────── */
export const sendApprovalRequestWhatsApp = async (ownerPhone, opts) => {
  const { requesterName, type, description } = opts;
  const message = [
    `⏳ *${type} Approval Required*`,
    ``,
    `Requested by: *${requesterName}*`,
    `Details: ${description}`,
    ``,
    `Please log in to Amaira ERP to approve or reject.`,
  ].join("\n");

  return sendWhatsAppMessage(ownerPhone, message);
};

/* ── Return confirmation ──────────────────────────────────── */
export const sendReturnConfirmationWhatsApp = async (sale, refundAmount, company) => {
  const phone    = formatPhone(sale.mobileNumber);
  if (!phone) return { success: false, error: "No mobile number" };

  const compName = company?.name || "Amaira";
  const fmtINR   = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

  const message = [
    `✅ *Return Processed — ${compName}*`,
    ``,
    `Invoice: ${sale.invoiceNo}`,
    `Customer: ${sale.customerName}`,
    `Refund Amount: *${fmtINR(refundAmount)}*`,
    ``,
    `Please collect your refund at the counter.`,
    `Thank you for shopping with us! 🙏`,
  ].join("\n");

  return sendWhatsAppMessage(sale.mobileNumber, message);
};
