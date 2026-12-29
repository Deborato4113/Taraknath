"use client";

import { Check, GitCompare } from "lucide-react";
import { useCompare } from "./CompareContext";
import type { CompareItem } from "./CompareContext";

// Small "Compare" toggle. Safe to drop inside a product card that is itself
// a <Link>: the click is stopped from following the link.
//   <CompareButton product={{ slug, category, name, image }} />
export default function CompareButton({ product, className = "" }: { product: CompareItem; className?: string }) {
  const { has, toggle } = useCompare();
  const active = has(product.slug);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(product);
      }}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide transition-colors ${
        active ? "text-blue-800" : "text-gray-500 hover:text-blue-800"
      } ${className}`}
    >
      {active ? <Check size={13} /> : <GitCompare size={13} />}
      {active ? "Added to compare" : "Compare"}
    </button>
  );
}
