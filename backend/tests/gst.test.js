// Tests for backend/src/lib/gst.js — GSTIN validation and the
// tax-inclusive invoice maths. Pure functions, no mocks needed.

const { isValidGstin, normalizeGstin, gstinCheckChar, allocate, buildInvoice, getSeller } = require("../src/lib/gst");

describe("GSTIN validation", () => {
  test("accepts a correctly formatted GSTIN with a valid check character", () => {
    expect(isValidGstin("27AAPFU0939F1ZV")).toBe(true);
  });

  test("normalises case and whitespace before checking", () => {
    expect(isValidGstin("  27aapfu0939f1zv ")).toBe(true);
    expect(normalizeGstin("  27aapfu0939f1zv ")).toBe("27AAPFU0939F1ZV");
  });

  test("rejects a wrong check character", () => {
    expect(isValidGstin("27AAPFU0939F1ZX")).toBe(false);
  });

  test("rejects wrong length, bad state code, missing Z, junk", () => {
    expect(isValidGstin("27AAPFU0939F1Z")).toBe(false); // 14 chars
    expect(isValidGstin("27AAPFU0939F1ZVV")).toBe(false); // 16 chars
    expect(isValidGstin("00AAPFU0939F1ZV")).toBe(false); // state 00
    expect(isValidGstin("40AAPFU0939F1ZV")).toBe(false); // state 40
    expect(isValidGstin("27AAPFU0939F1AV")).toBe(false); // 14th char must be Z
    expect(isValidGstin("not a gstin")).toBe(false);
    expect(isValidGstin("")).toBe(false);
    expect(isValidGstin(null)).toBe(false);
  });

  test("check character is computed from the first 14 characters", () => {
    expect(gstinCheckChar("27AAPFU0939F1Z")).toBe("V");
  });
});

describe("allocate()", () => {
  test("splits proportionally and always sums to the total", () => {
    const parts = allocate(100, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2);
    expect(parts).toEqual([33.33, 33.33, 33.34]);
  });

  test("zero total or zero weights -> all zeros", () => {
    expect(allocate(0, [10, 20])).toEqual([0, 0]);
    expect(allocate(50, [0, 0])).toEqual([0, 0]);
  });

  test("weights are respected", () => {
    expect(allocate(30, [100, 200])).toEqual([10, 20]);
  });
});

function order(overrides = {}) {
  return {
    id: "clx1234567890abcdef",
    createdAt: new Date("2026-10-20T10:00:00Z"),
    discount: 0,
    items: [
      { quantity: 2, price: 590, product: { name: "Bush", sku: "B-1" } }, // 1180 gross
      { quantity: 1, price: 118, product: { name: "Seal", sku: "S-1" } }, // 118 gross
    ],
    address: { state: "West Bengal" },
    ...overrides,
  };
}
const seller = { state: "West Bengal" };

describe("buildInvoice() — tax is backed OUT of tax-inclusive prices", () => {
  test("18% inclusive: taxable = paid / 1.18, tax = the remainder", () => {
    const inv = buildInvoice(order(), seller, 18);
    // 1298 total paid -> taxable 1100, tax 198
    expect(inv.totals.total).toBe(1298);
    expect(inv.totals.taxable).toBe(1100);
    expect(inv.totals.cgst + inv.totals.sgst + inv.totals.igst).toBeCloseTo(198, 2);
  });

  test("same state -> CGST + SGST (half each), no IGST", () => {
    const inv = buildInvoice(order(), seller, 18);
    expect(inv.intraState).toBe(true);
    expect(inv.totals.igst).toBe(0);
    expect(inv.totals.cgst).toBe(99);
    expect(inv.totals.sgst).toBe(99);
  });

  test("different state -> IGST only", () => {
    const inv = buildInvoice(order({ address: { state: "Maharashtra" } }), seller, 18);
    expect(inv.intraState).toBe(false);
    expect(inv.totals.cgst).toBe(0);
    expect(inv.totals.sgst).toBe(0);
    expect(inv.totals.igst).toBe(198);
  });

  test("state comparison ignores case and spaces", () => {
    expect(buildInvoice(order({ address: { state: "  west bengal " } }), seller, 18).intraState).toBe(true);
  });

  test("missing shipping address is treated as inter-state (IGST)", () => {
    expect(buildInvoice(order({ address: null }), seller, 18).intraState).toBe(false);
  });

  test("discount is spread across lines and total = subtotal - discount", () => {
    const inv = buildInvoice(order({ discount: 100 }), seller, 18);
    expect(inv.totals.gross).toBe(1298);
    expect(inv.totals.discount).toBe(100);
    expect(inv.totals.total).toBe(1198);
    expect(inv.lines.reduce((a, l) => a + l.discount, 0)).toBeCloseTo(100, 2);
  });

  test("per-line figures always add up to the invoice totals", () => {
    const inv = buildInvoice(order({ discount: 37.77 }), seller, 18);
    const sum = (k) => Math.round(inv.lines.reduce((a, l) => a + l[k], 0) * 100) / 100;
    expect(sum("taxable")).toBe(inv.totals.taxable);
    expect(sum("total")).toBe(inv.totals.total);
    for (const l of inv.lines) {
      expect(Math.round((l.taxable + l.cgst + l.sgst + l.igst) * 100) / 100).toBe(l.total);
    }
  });

  test("0% rate -> no tax at all", () => {
    const inv = buildInvoice(order(), seller, 0);
    expect(inv.totals.taxable).toBe(1298);
    expect(inv.totals.cgst + inv.totals.sgst + inv.totals.igst).toBe(0);
  });

  test("invoice number comes from the order id", () => {
    expect(buildInvoice(order(), seller, 18).invoiceNumber).toBe("INV-90ABCDEF");
  });

  test("an invalid rate falls back to 18%", () => {
    expect(buildInvoice(order(), seller, NaN).gstRate).toBe(18);
    expect(buildInvoice(order(), seller, -5).gstRate).toBe(18);
  });
});

describe("getSeller()", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  test("falls back to sensible defaults", () => {
    delete process.env.SELLER_GSTIN;
    delete process.env.SELLER_STATE;
    const s = getSeller();
    expect(s.name).toBe("Taraknath Engineering Works");
    expect(s.state).toBe("West Bengal");
    expect(s.gstin).toBe("");
  });

  test("reads and normalises SELLER_GSTIN from the environment", () => {
    process.env.SELLER_GSTIN = " 19abcde1234f1z5 ";
    expect(getSeller().gstin).toBe("19ABCDE1234F1Z5");
  });
});
