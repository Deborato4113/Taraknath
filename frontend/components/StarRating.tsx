"use client";

import { useState } from "react";
import { Star } from "lucide-react";

// Dual-purpose: read-only display (pass `value`, a number, possibly with
// a decimal like 4.3 — partial stars aren't rendered, it just rounds) or
// an interactive picker (pass `onChange` to make it clickable).
export default function StarRating({
  value = 0,
  onChange,
  size = 16,
}: {
  value?: number;
  onChange?: (rating: number) => void;
  size?: number;
}) {
  const [hover, setHover] = useState(0);
  const display = onChange && hover ? hover : Math.round(value);

  // Display only: one labelled image for screen readers, not five
  // disabled buttons with no name.
  if (!onChange) {
    return (
      <span
        role="img"
        aria-label={`Rated ${Number(value) || 0} out of 5 stars`}
        className="inline-flex items-center gap-0.5"
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={size}
            aria-hidden="true"
            className={n <= display ? "fill-amber-400 text-amber-400" : "fill-none text-gray-300"}
          />
        ))}
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          className="cursor-pointer"
          aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
        >
          <Star
            size={size}
            className={n <= display ? "fill-amber-400 text-amber-400" : "fill-none text-gray-300"}
          />
        </button>
      ))}
    </div>
  );
}
