/** Frontend GST utility — matches backend gst.service.js exactly */
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
export const getGSTRate = (unitPrice) => unitPrice > 2500 ? 18 : 5
export const fmtINR = (amount) =>
  `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const calcLineItem = ({ unitPrice, quantity, itemDiscount = 0, gstRate, intraState = true }) => {
  const priceAfterDiscount = Math.max(0, unitPrice - itemDiscount)
  const taxableValue       = round2(priceAfterDiscount * quantity)
  const gstAmount          = round2((taxableValue * gstRate) / 100)
  const cgst               = intraState ? round2(gstAmount / 2) : 0
  const sgst               = intraState ? round2(gstAmount / 2) : 0
  const igst               = intraState ? 0 : gstAmount
  const finalAmount        = round2(taxableValue + gstAmount)
  return { unitPrice, quantity, itemDiscount, priceAfterDiscount, taxableValue, gstRate, gstAmount, cgst, sgst, igst, finalAmount }
}

export const calcBill = ({ items, billDiscount = 0, customCharges = 0, deliveryCharges = 0, intraState = true }) => {
  const lineItems     = items.map(i => calcLineItem({ ...i, intraState }))
  const subTotal      = round2(lineItems.reduce((s, i) => s + i.taxableValue, 0))
  const totalGST      = round2(lineItems.reduce((s, i) => s + i.gstAmount,   0))
  const totalCGST     = round2(lineItems.reduce((s, i) => s + i.cgst,        0))
  const totalSGST     = round2(lineItems.reduce((s, i) => s + i.sgst,        0))
  const totalIGST     = round2(lineItems.reduce((s, i) => s + i.igst,        0))
  const itemsTotal    = round2(lineItems.reduce((s, i) => s + i.finalAmount,  0))
  const totalAmount   = round2(Math.max(0, itemsTotal - billDiscount + customCharges + deliveryCharges))
  return { lineItems, subTotal, totalGST, totalCGST, totalSGST, totalIGST, itemsTotal, totalAmount, billDiscount, customCharges, deliveryCharges }
}

export const calcReturnRefund = (returnItems) => {
  let refundAmount = 0, refundGST = 0, refundTaxable = 0
  for (const { saleItem, returnQty } of returnItems) {
    const unitFinal   = round2(saleItem.finalAmount  / saleItem.quantity)
    const unitGST     = round2(saleItem.gstAmount    / saleItem.quantity)
    const unitTaxable = round2((saleItem.finalAmount - saleItem.gstAmount) / saleItem.quantity)
    refundAmount  += round2(unitFinal   * returnQty)
    refundGST     += round2(unitGST     * returnQty)
    refundTaxable += round2(unitTaxable * returnQty)
  }
  return { refundAmount: round2(refundAmount), refundGST: round2(refundGST), refundTaxable: round2(refundTaxable) }
}
