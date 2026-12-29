"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { X, ShoppingCart } from "lucide-react";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import PriceTag from "../../components/PriceTag";
import RatingBadge from "../../components/RatingBadge";
import StockBadge from "../../components/StockBadge";
import { useCompare } from "../../components/CompareContext";
import type { ApiProduct } from "../../lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// Side-by-side comparison of up to 3 products picked via the "Compare"
// buttons around the site. Product details are fetched fresh from the API
// (the picks only remember a slug), so prices and stock are always current.
export default function ComparePage() {
  const { items, remove, clear } = useCompare();
  const [products, setProducts] = useState<Record<string, ApiProduct | "missing" | undefined>>({}); // by slug
  const [loading, setLoading] = useState(true);

  const slugKey = items.map((i) => i.slug).join(",");

  useEffect(() => {
    if (items.length === 0) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);

    Promise.all(
      items.map((i) =>
        fetch(`${API_URL}/api/products/${encodeURIComponent(i.slug)}`)
          .then<ApiProduct | "missing">((res) => (res.ok ? res.json() : "missing"))
          .catch(() => "missing" as const)
          .then((data) => [i.slug, data] as const)
      )
    ).then((pairs) => {
      if (cancelled) return;
      setProducts(Object.fromEntries(pairs));
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugKey]);

  const cols = items.map((i) => {
    const p = products[i.slug];
    const image = (p && p !== "missing" && p.images?.[0]?.url) || i.image;
    return { pick: i, p, image };
  });

  // Each row of the table: its label, and how to show it for one product.
  const rows: [label: string, render: (p: ApiProduct) => ReactNode][] = [
    ["Price", (p) => (p.price ? <PriceTag price={p.price} mrp={p.mrp} size="sm" /> : <span className="text-sm text-gray-600">Quote on request</span>)],
    ["Rating", (p) => ((p.ratingCount || 0) > 0 ? <RatingBadge average={p.ratingAvg} count={p.ratingCount} /> : <span className="text-sm text-gray-400">No reviews yet</span>)],
    ["Availability", (p) =>
      p.isBuyable ? <StockBadge stock={p.stock} isBuyable={p.isBuyable} showInStock /> : <span className="text-sm text-gray-600">Available on request</span>],
    ["Category", (p) => p.category?.name || "—"],
    ["Project / spec tag", (p) => p.tag || "—"],
    ["SKU", (p) => <span className="mono text-xs">{p.sku || "—"}</span>],
    ["Description", (p) => <span className="text-sm text-gray-600 leading-relaxed line-clamp-6">{p.description}</span>],
  ];

  return (
    <div className="min-h-screen bg-white flex flex-col" style={{ fontFamily: "'Inter', sans-serif" }}>
      <Header />

      <div className="flex-1 max-w-7xl mx-auto w-full px-5 sm:px-8 py-10 sm:py-14">
        <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">Side by side</p>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase">Compare Products</h1>
          {items.length > 0 && (
            <button onClick={clear} className="text-xs font-semibold text-gray-500 hover:text-red-600">
              Clear all
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-gray-500 mb-6">
              You haven't picked any products to compare yet. Use the “Compare” button on a product to add it here.
            </p>
            <Link
              href="/products"
              className="inline-block bg-gray-900 hover:bg-red-600 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-7 py-4"
            >
              Browse Products
            </Link>
          </div>
        ) : loading ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : (
          <>
            {items.length === 1 && (
              <p className="text-sm text-gray-500 mb-6">Pick at least one more product to see them side by side.</p>
            )}
            <div className="overflow-x-auto border border-gray-200">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr>
                    <th className="w-36 p-4 bg-gray-50 border-b border-gray-200" />
                    {cols.map(({ pick, image }) => (
                      <th key={pick.slug} className="p-4 align-top border-b border-l border-gray-200 font-normal w-1/3">
                        <div className="flex justify-end -mt-1 -mr-1 mb-1">
                          <button
                            onClick={() => remove(pick.slug)}
                            aria-label={`Remove ${pick.name}`}
                            className="text-gray-400 hover:text-red-600"
                          >
                            <X size={16} />
                          </button>
                        </div>
                        <Link href={`/products/${pick.category}/${pick.slug}`} className="block group">
                          <div className="aspect-square bg-gray-100 relative mb-3 max-w-[200px]">
                            {image && (
                              <Image
                                src={image}
                                alt={pick.name}
                                fill
                                sizes="200px"
                                className="object-contain p-3"
                              />
                            )}
                          </div>
                          <p className="font-bold text-gray-900 text-sm heading-font uppercase leading-snug group-hover:text-red-600 transition-colors">
                            {pick.name}
                          </p>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, render]) => (
                    <tr key={label} className="align-top">
                      <th scope="row" className="p-4 bg-gray-50 border-b border-gray-200 text-xs font-semibold tracking-wide uppercase text-gray-500">
                        {label}
                      </th>
                      {cols.map(({ pick, p }) => (
                        <td key={pick.slug} className="p-4 border-b border-l border-gray-200 text-sm text-gray-800">
                          {!p || p === "missing" ? (
                            <span className="text-gray-400">No longer available</span>
                          ) : (
                            render(p)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td className="p-4 bg-gray-50" />
                    {cols.map(({ pick, p }) => (
                      <td key={pick.slug} className="p-4 border-l border-gray-200">
                        <Link
                          href={`/products/${pick.category}/${pick.slug}`}
                          className="inline-flex items-center gap-2 bg-blue-800 hover:bg-blue-900 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-5 py-3"
                        >
                          {p && p !== "missing" && p.isBuyable ? <><ShoppingCart size={14} /> View &amp; Buy</> : "View product"}
                        </Link>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <Footer />
    </div>
  );
}
