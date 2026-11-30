// Renders a GST invoice as a PDF stream using pdfkit.
//
// pdfkit's built-in fonts (Helvetica) have no ₹ glyph, so amounts are
// written as "Rs." — embedding a TTF would fix that if you want the symbol.

const PDFDocument = require("pdfkit");

const money = (n) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dateStr = (d) =>
  new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

function renderInvoice({ order, invoice, seller, buyer }, stream) {
  const doc = new PDFDocument({ size: "A4", margin: 40, info: { Title: invoice.invoiceNumber } });
  doc.pipe(stream);

  const left = 40;
  const right = doc.page.width - 40;
  const width = right - left;
  const hasGstin = !!seller.gstin;

  // ── Header ──────────────────────────────────────────────
  doc.font("Helvetica-Bold").fontSize(18).fillColor("#111").text(hasGstin ? "TAX INVOICE" : "INVOICE", left, 40);
  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor("#555")
    .text("Original for recipient", left, 62);

  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111").text(seller.name, left, 90);
  doc.font("Helvetica").fontSize(9).fillColor("#444").text(seller.address, left, 106, { width: 260 });
  let y = doc.y + 2;
  if (hasGstin) {
    doc.text(`GSTIN: ${seller.gstin}`, left, y);
    y = doc.y;
  }
  if (seller.phone) {
    doc.text(`Phone: ${seller.phone}`, left, y);
    y = doc.y;
  }
  if (seller.email) {
    doc.text(`Email: ${seller.email}`, left, y);
    y = doc.y;
  }

  // Invoice meta, right-aligned block
  const metaX = 340;
  const meta = [
    ["Invoice No.", invoice.invoiceNumber],
    ["Invoice Date", dateStr(invoice.date)],
    ["Order ID", order.id],
    ["Place of Supply", order.address?.state || "—"],
  ];
  let my = 90;
  doc.fontSize(9);
  for (const [k, v] of meta) {
    doc.font("Helvetica").fillColor("#666").text(k, metaX, my, { width: 80 });
    doc.font("Helvetica-Bold").fillColor("#111").text(String(v), metaX + 85, my, { width: right - metaX - 85 });
    my = Math.max(doc.y, my + 14);
  }

  y = Math.max(y, my) + 14;
  doc.moveTo(left, y).lineTo(right, y).strokeColor("#ddd").stroke();
  y += 10;

  // ── Bill to / Ship to ───────────────────────────────────
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#666").text("BILL TO", left, y);
  doc.text("SHIP TO", metaX, y);
  y += 13;

  const billName = order.billingName || buyer.name || buyer.email || "Customer";
  const addr = order.address;
  const addrLines = addr
    ? [addr.line1, addr.line2, `${addr.city}, ${addr.state} - ${addr.pincode}`, addr.country, addr.phone && `Phone: ${addr.phone}`].filter(Boolean)
    : [];

  doc.font("Helvetica-Bold").fontSize(10).fillColor("#111").text(billName, left, y, { width: 250 });
  let by = doc.y;
  doc.font("Helvetica").fontSize(9).fillColor("#444");
  if (order.gstin) {
    doc.text(`GSTIN: ${order.gstin}`, left, by, { width: 250 });
    by = doc.y;
  }
  if (buyer.email) {
    doc.text(buyer.email, left, by, { width: 250 });
    by = doc.y;
  }

  doc.font("Helvetica").fontSize(9).fillColor("#444").text(addrLines.join("\n") || "—", metaX, y, { width: right - metaX });
  y = Math.max(by, doc.y) + 16;

  // ── Items table ─────────────────────────────────────────
  const intra = invoice.intraState;
  const cols = intra
    ? [
        ["#", 22, "left"],
        ["Item", 150, "left"],
        ["Qty", 28, "right"],
        ["Taxable", 66, "right"],
        ["CGST", 56, "right"],
        ["SGST", 56, "right"],
        ["Total", 0, "right"], // width filled below
      ]
    : [
        ["#", 22, "left"],
        ["Item", 190, "left"],
        ["Qty", 30, "right"],
        ["Taxable", 76, "right"],
        ["IGST", 70, "right"],
        ["Total", 0, "right"],
      ];
  const used = cols.reduce((a, c) => a + c[1], 0);
  cols[cols.length - 1][1] = width - used;

  const colX = [];
  let cx = left;
  for (const c of cols) {
    colX.push(cx);
    cx += c[1];
  }

  function drawHeader(atY) {
    doc.rect(left, atY, width, 20).fill("#f3f4f6");
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#333");
    cols.forEach((c, i) => {
      doc.text(
        c[0] + (c[0] === "CGST" || c[0] === "SGST" || c[0] === "IGST" ? ` @${intra ? invoice.gstRate / 2 : invoice.gstRate}%` : ""),
        colX[i] + 4,
        atY + 6,
        { width: c[1] - 8, align: c[2] }
      );
    });
    return atY + 24;
  }

  y = drawHeader(y);

  invoice.lines.forEach((l, idx) => {
    const rowHeight = 28;
    if (y + rowHeight > doc.page.height - 150) {
      doc.addPage();
      y = drawHeader(40);
    }
    doc.font("Helvetica").fontSize(8.5).fillColor("#111");
    const cells = intra
      ? [String(idx + 1), l.name, String(l.quantity), money(l.taxable), money(l.cgst), money(l.sgst), money(l.total)]
      : [String(idx + 1), l.name, String(l.quantity), money(l.taxable), money(l.igst), money(l.total)];
    cells.forEach((text, i) => {
      doc.text(text, colX[i] + 4, y, { width: cols[i][1] - 8, align: cols[i][2], height: rowHeight - 4, ellipsis: true });
    });
    if (l.sku) {
      doc.font("Helvetica").fontSize(7).fillColor("#888").text(`SKU ${l.sku}`, colX[1] + 4, y + 11, { width: cols[1][1] - 8 });
    }
    y += rowHeight;
    doc.moveTo(left, y - 3).lineTo(right, y - 3).strokeColor("#eee").stroke();
  });

  // ── Totals ──────────────────────────────────────────────
  if (y + 120 > doc.page.height - 60) {
    doc.addPage();
    y = 40;
  }
  y += 8;
  const t = invoice.totals;
  const rows = [["Items total (incl. GST)", t.gross]];
  if (t.discount > 0) rows.push([`Discount${order.coupon?.code ? ` (${order.coupon.code})` : ""}`, -t.discount]);
  rows.push(["Taxable value", t.taxable]);
  if (intra) {
    rows.push([`CGST @ ${invoice.gstRate / 2}%`, t.cgst], [`SGST @ ${invoice.gstRate / 2}%`, t.sgst]);
  } else {
    rows.push([`IGST @ ${invoice.gstRate}%`, t.igst]);
  }

  const labelX = 330;
  doc.fontSize(9);
  for (const [label, amount] of rows) {
    doc.font("Helvetica").fillColor("#555").text(label, labelX, y, { width: 130 });
    doc.fillColor("#111").text(`${amount < 0 ? "-" : ""}Rs. ${money(Math.abs(amount))}`, labelX + 130, y, { width: right - labelX - 130, align: "right" });
    y += 15;
  }
  doc.moveTo(labelX, y).lineTo(right, y).strokeColor("#999").stroke();
  y += 6;
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#111").text("Grand total", labelX, y, { width: 130 });
  doc.text(`Rs. ${money(t.total)}`, labelX + 130, y, { width: right - labelX - 130, align: "right" });
  y += 30;

  // ── Footer notes ────────────────────────────────────────
  doc.font("Helvetica").fontSize(8).fillColor("#666");
  doc.text(
    "All prices on this website are inclusive of GST; the tax shown above is the portion contained in the amount paid. " +
      (hasGstin ? "" : "Seller GSTIN is not configured, so this document is not a valid tax invoice. ") +
      "This is a computer-generated invoice and does not require a signature.",
    left,
    y,
    { width }
  );

  doc.end();
}

module.exports = { renderInvoice };
