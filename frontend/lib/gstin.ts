// GSTIN checking for the checkout form — a mirror of the backend's
// src/lib/gst.js so a typo is caught instantly, before the order is
// created. The backend re-validates, so this is a convenience only.
const GSTIN_REGEX = /^(0[1-9]|[1-2][0-9]|3[0-9])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function normalizeGstin(value: string | null | undefined): string {
  return String(value || "").trim().toUpperCase();
}

function checkChar(first14: string): string | null {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = CHARSET.indexOf(first14[i]);
    if (value < 0) return null;
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARSET[(36 - (sum % 36)) % 36];
}

export function isValidGstin(value: string | null | undefined): boolean {
  const g = normalizeGstin(value);
  return GSTIN_REGEX.test(g) && checkChar(g.slice(0, 14)) === g[14];
}
