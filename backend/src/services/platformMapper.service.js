export const mapAmazonIndia = (row) => {
  return {
    platformOrderId: row["order-id"],
    sku: row["sku"],
    quantity: parseInt(row["quantity-purchased"]),
    customerName: row["buyer-name"],
    mobileNumber: row["buyer-phone-number"] || "0000000000",
    totalAmount: parseFloat(row["item-price"]),
  };
};
