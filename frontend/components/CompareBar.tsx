"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useCompare, MAX_COMPARE } from "./CompareContext";

// Sticky tray along the bottom edge once at least one product is picked.
export default function CompareBar() {
  const { items, remove, clear } = useCompare();
  const pathname = usePathname();

  // Hidden at checkout too: it would cover the Pay button.
  if (items.length === 0 || pathname === "/compare" || pathname === "/checkout") return null;

  // A product page shows its own sticky "Add to cart" bar on phones; sit
  // just above it rather than underneath.
  const onProductPage = /^\/products\/[^/]+\/[^/]+/.test(pathname || "");

  return (
    <div
      className={`fixed inset-x-0 z-40 bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] ${
        onProductPage ? "bottom-[4.5rem] md:bottom-0" : "bottom-0"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 pr-20 sm:pr-24 flex items-center gap-3 sm:gap-5">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 overflow-x-auto">
          {items.map((p) => (
            <div key={p.slug} className="relative flex-shrink-0 w-12 h-12 sm:w-14 sm:h-14 border border-gray-200 bg-gray-50">
              {p.image ? (
                <Image src={p.image} alt={p.name} fill sizes="56px" className="object-contain p-1" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-[8px] text-gray-300 uppercase">No img</span>
              )}
              <button
                onClick={() => remove(p.slug)}
                aria-label={`Remove ${p.name} from comparison`}
                className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-gray-900 text-white flex items-center justify-center hover:bg-red-600"
              >
                <X size={11} />
              </button>
            </div>
          ))}
          <span className="hidden sm:inline text-xs text-gray-500 whitespace-nowrap">
            {items.length} of {MAX_COMPARE} selected
          </span>
        </div>

        <button onClick={clear} className="text-xs font-semibold text-gray-500 hover:text-red-600 whitespace-nowrap">
          Clear
        </button>
        {items.length >= 2 ? (
          <Link
            href="/compare"
            className="bg-blue-800 hover:bg-blue-900 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-4 sm:px-6 py-3 whitespace-nowrap"
          >
            Compare ({items.length})
          </Link>
        ) : (
          <span className="text-xs text-gray-400 whitespace-nowrap">Add one more</span>
        )}
      </div>
    </div>
  );
}
