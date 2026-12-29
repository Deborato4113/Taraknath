import type { Money } from "../lib/types";

// Flipkart/Amazon-style price: ₹999  ~~₹1,299~~  23% off
//
// `mrp` is the optional "original" price an admin can set on a product. The
// strikethrough + discount only appear when mrp is actually higher than the
// selling price, so products without an MRP just show the plain price.
// No hooks or browser APIs, so this works in server and client components.

export function discountPercent(price: Money | null | undefined, mrp: Money | null | undefined): number {
  const p = Number(price);
  const m = Number(mrp);
  if (!Number.isFinite(p) || !Number.isFinite(m) || m <= p || m <= 0) return 0;
  const pct = Math.round((1 - p / m) * 100);
  return pct >= 1 ? pct : 0;
}

const fmt = (n: Money | number | null | undefined) => `₹${Number(n).toLocaleString("en-IN")}`;

// size: "sm" (cards) | "lg" (product page)
export default function PriceTag({
  price,
  mrp,
  size = "sm",
  className = "",
}: {
  price: Money | null;
  mrp?: Money | null;
  size?: "sm" | "lg";
  className?: string;
}) {
  if (price == null || price === "") return null;

  const pct = discountPercent(price, mrp);
  const large = size === "lg";

  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className}`}>
      <span className={large ? "text-2xl font-bold text-gray-900 heading-font" : "text-sm font-bold text-gray-900"}>
        {fmt(price)}
      </span>
      {pct > 0 && (
        <>
          <span className={`${large ? "text-sm" : "text-xs"} text-gray-400 line-through`}>{fmt(mrp)}</span>
          <span className={`${large ? "text-sm" : "text-xs"} font-semibold text-green-700`}>{pct}% off</span>
        </>
      )}
    </span>
  );
}
