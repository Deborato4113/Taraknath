// GST helpers — GSTIN validation and invoice maths.
//
// Prices in this shop are TAX-INCLUSIVE (the product page says "Inclusive
// of taxes"), so an invoice has to back the tax OUT of the amount the
// customer paid rather than adding it on top:
//     taxable value = amount paid / (1 + rate/100)
//     tax           = amount paid − taxable value
//
// IMPORTANT for the business: real GST rates depend on each product's HSN
// code (marine/industrial parts are commonly 18%, but not always). This
// applies ONE flat rate (GST_RATE, default 18) to every line. If different
// products need different rates, add an hsn/gstRate column to Product and
// pass the rate per line — buildInvoice already computes tax per line.

// ── GSTIN validation ───────────────────────────────────────────────────
// Format: 2-digit state code, 10-char PAN, 1 entity digit/letter, "Z",
// and a check character computed from the first 14 characters.
const GSTIN_REGEX = /^(0[1-9]|[1-2][0-9]|3[0-9])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = CHARSET.indexOf(first14[i]);
    if (value < 0) return null;
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARSET[(36 - (sum % 36)) % 36];
}

function normalizeGstin(value) {
  return String(value || "").trim().toUpperCase();
}

function isValidGstin(value) {
  const g = normalizeGstin(value);
  if (!GSTIN_REGEX.test(g)) return false;
  return gstinCheckChar(g.slice(0, 14)) === g[14];
}

// ── Money helpers ──────────────────────────────────────────────────────
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Splits `total` across lines in proportion to `weights`, rounding each to
// 2 decimals and putting any leftover paise on the last line so the parts
// always add up to exactly `total`.
function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const parts = weights.map((w) => round2((total * w) / sum));
  const diff = round2(total - parts.reduce((a, b) => a + b, 0));
  parts[parts.length - 1] = round2(parts[parts.length - 1] + diff);
  return parts;
}

const sameState = (a, b) =>
  !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// Builds everything the PDF needs from an order that was loaded with
// items(+product), address, user and coupon.
function buildInvoice(order, seller, rate = Number(process.env.GST_RATE || 18)) {
  const gstRate = Number.isFinite(rate) && rate >= 0 ? rate : 18;

  const grossLines = order.items.map((i) => round2(Number(i.price) * i.quantity));
  const discounts = allocate(Number(order.discount || 0), grossLines);

  const intraState = sameState(seller.state, order.address?.state);

  const lines = order.items.map((item, idx) => {
    const paid = round2(grossLines[idx] - discounts[idx]); // tax-inclusive, after discount
    const taxable = round2(paid / (1 + gstRate / 100));
    const tax = round2(paid - taxable);
    const cgst = intraState ? round2(tax / 2) : 0;
    const sgst = intraState ? round2(tax - cgst) : 0;
    const igst = intraState ? 0 : tax;
    return {
      name: item.product?.name || "Item",
      sku: item.product?.sku || "",
      quantity: item.quantity,
      unitPrice: round2(Number(item.price)),
      gross: grossLines[idx],
      discount: discounts[idx],
      taxable,
      cgst,
      sgst,
      igst,
      total: paid,
    };
  });

  const sum = (key) => round2(lines.reduce((a, l) => a + l[key], 0));

  return {
    invoiceNumber: `INV-${order.id.slice(-8).toUpperCase()}`,
    date: order.createdAt,
    gstRate,
    intraState,
    lines,
    totals: {
      gross: sum("gross"),
      discount: sum("discount"),
      taxable: sum("taxable"),
      cgst: sum("cgst"),
      sgst: sum("sgst"),
      igst: sum("igst"),
      total: sum("total"),
    },
  };
}

function getSeller() {
  return {
    name: process.env.SELLER_NAME || "Taraknath Engineering Works",
    address:
      process.env.SELLER_ADDRESS ||
      "135, Rafi Ahmed Kidwai Road, Kolkata - 700 055, West Bengal, India",
    state: process.env.SELLER_STATE || "West Bengal",
    gstin: normalizeGstin(process.env.SELLER_GSTIN),
    phone: process.env.SELLER_PHONE || "",
    email: process.env.SELLER_EMAIL || "",
  };
}

module.exports = {
  isValidGstin,
  normalizeGstin,
  gstinCheckChar,
  buildInvoice,
  getSeller,
  allocate,
  round2,
};
