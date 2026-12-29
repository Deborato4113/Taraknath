// Stock status for BUYABLE products only — quote-only items have no stock
// count, so they never show "Out of stock".
//   0        -> red "Out of stock"
//   1..5     -> amber "Only N left"  (the urgency cue Amazon/Flipkart use)
//   6+       -> nothing, unless showInStock (product page shows a green "In stock")
// Renders nothing when stock isn't a number (e.g. data from an older API).

export const LOW_STOCK_THRESHOLD = 5;

export default function StockBadge({
  stock,
  isBuyable,
  showInStock = false,
  className = "",
}: {
  stock: number | null;
  isBuyable: boolean;
  showInStock?: boolean;
  className?: string;
}) {
  if (!isBuyable || typeof stock !== "number") return null;

  if (stock < 1) {
    return (
      <span className={`inline-block text-[11px] font-semibold text-red-600 uppercase tracking-wide ${className}`}>
        Out of stock
      </span>
    );
  }
  if (stock <= LOW_STOCK_THRESHOLD) {
    return (
      <span className={`inline-block text-[11px] font-semibold text-amber-600 ${className}`}>
        Only {stock} left
      </span>
    );
  }
  if (showInStock) {
    return (
      <span className={`inline-block text-xs font-semibold text-green-700 ${className}`}>In stock</span>
    );
  }
  return null;
}
