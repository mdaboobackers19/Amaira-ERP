export const stockPendingTemplate = ({
  variantName,
  barcode,
  quantity,
  approveLink,
  rejectLink,
}) => {
  return `
  <div style="font-family: Arial; padding:20px;">
    <h2 style="color:#222;">📦 Stock Approval Required</h2>
    <p><strong>Variant:</strong> ${variantName}</p>
    <p><strong>Barcode:</strong> ${barcode}</p>
    <p><strong>Quantity:</strong> ${quantity}</p>

    <div style="margin-top:20px;">
      <a href="${approveLink}" 
         style="background:#28a745;color:white;padding:10px 20px;
         text-decoration:none;border-radius:5px;margin-right:10px;">
         Approve
      </a>

      <a href="${rejectLink}" 
         style="background:#dc3545;color:white;padding:10px 20px;
         text-decoration:none;border-radius:5px;">
         Reject
      </a>
    </div>

    <p style="margin-top:30px;font-size:12px;color:gray;">
      Amaira ERP – Inventory Governance System
    </p>
  </div>
  `;
};