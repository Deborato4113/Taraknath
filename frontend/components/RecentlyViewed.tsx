"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { readRecentlyViewed } from "../lib/recentlyViewed";
import PriceTag from "./PriceTag";
import type { RecentItem } from "../lib/types";

// A scrolling row of products this browser looked at recently. Renders
// nothing until there's something to show (and nothing on the server, so
// there's no hydration mismatch).
export default function RecentlyViewed({
  excludeSlug,
  title = "Recently Viewed",
}: {
  excludeSlug?: string;
  title?: string;
}) {
  const [items, setItems] = useState<RecentItem[]>([]);

  useEffect(() => {
    setItems(readRecentlyViewed().filter((p) => p.slug !== excludeSlug).slice(0, 8));
  }, [excludeSlug]);

  if (items.length === 0) return null;

  return (
    <section className="mt-14" aria-label={title}>
      <h2 className="text-xs font-bold tracking-widest uppercase text-gray-900 mb-4">{title}</h2>
      <div className="flex gap-4 overflow-x-auto pb-3" style={{ scrollbarWidth: "thin" }}>
        {items.map((p) => (
          <Link
            key={p.slug}
            href={`/products/${p.category}/${p.slug}`}
            className="w-40 sm:w-44 flex-shrink-0 border border-gray-200 hover:border-blue-800 transition-colors bg-white group"
          >
            <div className="aspect-square bg-gray-100 relative overflow-hidden">
              {p.image ? (
                <Image
                  src={p.image}
                  alt={p.name}
                  fill
                  sizes="176px"
                  className="object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="mono text-[9px] text-gray-300 tracking-widest uppercase">No Image</span>
                </div>
              )}
            </div>
            <div className="p-3">
              <p className="text-xs font-semibold text-gray-900 leading-snug line-clamp-2 group-hover:text-red-600 transition-colors">
                {p.name}
              </p>
              {p.price ? (
                <div className="mt-1">
                  <PriceTag price={p.price} mrp={p.mrp} size="sm" />
                </div>
              ) : (
                <p className="text-xs text-gray-500 mt-1">Quote on request</p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
