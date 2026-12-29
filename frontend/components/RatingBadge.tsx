import { Star } from "lucide-react";

// Compact Flipkart-style rating pill: [4.3 ★] (12)
// Static markup (not the interactive StarRating widget), so it's safe to
// place inside a card that is itself a <Link>. Renders nothing when a
// product has no reviews yet.
export default function RatingBadge({
  average,
  count,
  className = "",
}: {
  average?: number | null;
  count?: number;
  className?: string;
}) {
  if (!count || count < 1 || average == null) return null;

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="inline-flex items-center gap-0.5 bg-green-700 text-white text-[11px] font-bold px-1.5 py-0.5 rounded-sm leading-none">
        {Number(average).toFixed(1)}
        <Star size={9} className="fill-white text-white" />
      </span>
      <span className="text-[11px] text-gray-500">({count})</span>
    </span>
  );
}
