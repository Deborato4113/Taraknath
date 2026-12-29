"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ShieldCheck, Wrench, Clock } from "lucide-react";
import Footer from "./Footer";
import Header from "./Header";
import PriceTag from "./PriceTag";
import StockBadge from "./StockBadge";
import RatingBadge from "./RatingBadge";
import CompareButton from "./CompareButton";
import type { Product, ServiceItem } from "../lib/types";

const BEARING_ICONS = [ShieldCheck, Wrench, Clock];

// What the page needs to know about a category: either a list of products,
// or (for "bearing") a list of services.
export type CategoryMeta =
  | { kind: "items"; name: string; tag: string | null; items: Product[] }
  | { kind: "bearing"; name: string; tag: string | null; items: ServiceItem[] };

function BearingGrid({ items }: { items: ServiceItem[] }) {
  return (
    <div className="grid sm:grid-cols-3 gap-6">
      {items.map((svc, i) => {
        const Icon = BEARING_ICONS[i];
        return (
          <div
            key={svc.name}
            className="bg-white border border-gray-200 hover:border-blue-800 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 p-8 relative"
          >
            <span className="absolute top-5 right-5 mono text-xs text-gray-200 font-semibold">0{i + 1}</span>
            <div className="w-12 h-12 bg-blue-800 flex items-center justify-center mb-5">
              <Icon className="text-white" size={20} />
            </div>
            <p className="font-bold text-gray-900 text-base mb-3 heading-font uppercase">{svc.name}</p>
            <p className="text-gray-500 text-sm leading-relaxed">{svc.desc}</p>
          </div>
        );
      })}
    </div>
  );
}

function ProductList({ items, category }: { items: Product[]; category: string }) {
  return (
    <div className="flex flex-col divide-y divide-gray-200 border border-gray-200">
      {items.map((item, i) => (
        <Link
          key={item.slug ?? i}
          href={`/products/${category}/${item.slug ?? i}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex gap-5 sm:gap-8 p-5 sm:p-6 bg-white hover:bg-gray-50 transition-colors group"
        >
          {/* Product image */}
          <div className="w-[140px] sm:w-[180px] flex-shrink-0 aspect-square bg-gray-100 border border-gray-200 relative overflow-hidden">
            {item.image ? (
              <Image
                src={item.image}
                alt={item.name}
                fill
                sizes="180px"
                className="object-contain p-3 group-hover:scale-105 transition-transform duration-300"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <span className="mono text-[9px] text-gray-300 tracking-widest uppercase text-center px-2">
                  Image Placeholder
                </span>
              </div>
            )}
          </div>

          {/* Product info */}
          <div className="flex flex-col flex-1 min-w-0 py-1">
            <p className="mono text-[10px] text-blue-800 tracking-widest uppercase mb-1.5">
              {item.tag}
            </p>
            <h3 className="font-bold text-gray-900 text-base sm:text-lg heading-font uppercase leading-snug mb-2 group-hover:text-red-600 transition-colors">
              {item.name}
            </h3>
            <p className="text-gray-500 text-sm leading-relaxed mb-4 line-clamp-2">
              {item.desc}
            </p>

            {/* Buyable products get the store treatment (rating, price, stock);
                quote-only products keep "Available on Request". */}
            {item.isBuyable && item.price != null ? (
              <div className="mt-auto space-y-1.5">
                <RatingBadge average={item.ratingAvg} count={item.ratingCount} />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <PriceTag price={item.price} mrp={item.mrp} size="sm" />
                  <StockBadge stock={item.stock} isBuyable={item.isBuyable} />
                </div>
                <span className="block mono text-[10px] text-gray-400 tracking-widest uppercase">
                  ISO 9001:2015 Certified
                </span>
              </div>
            ) : (
              <div className="mt-auto flex flex-wrap gap-4 items-center">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-green-500 rounded-full" />
                  <span className="text-xs text-gray-500">Available on Request</span>
                </div>
                <span className="mono text-[10px] text-gray-400 tracking-widest uppercase">
                  ISO 9001:2015 Certified
                </span>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-widest uppercase text-red-600 group-hover:gap-3 transition-all">
                View Full Detail <ArrowUpRight size={13} />
              </span>
              {item.slug && (
                <CompareButton product={{ slug: item.slug, category, name: item.name, image: item.image }} />
              )}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function CategoryPageClient({
  category,
  meta,
}: {
  category: string;
  meta: CategoryMeta;
}) {
  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "'Inter', sans-serif" }}>


      {/* Top bar */}
      <Header />
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3">
        <Link
          href="/#products"
          className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-gray-500 hover:text-red-600 transition-colors"
        >
          <ArrowLeft size={14} /> Back to All Products
        </Link>
      </div>

      {/* Page header */}
      <div className="bg-gray-50 border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-14 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
          <div>
            <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">
              Product Catalogue
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 heading-font uppercase">
              {meta.name}
            </h1>
            {meta.kind === "items" && (
              <p className="text-gray-500 text-sm mt-2 mono">
                {meta.items.length} results · {meta.tag}
              </p>
            )}
          </div>
          {category === "fabrication" && (
            <div className="sm:text-right flex-shrink-0">
              <p className="mono text-[10px] font-semibold tracking-[0.25em] text-blue-800 uppercase mb-1">
                Our Customer
              </p>
              <p className="text-gray-700 text-xs sm:text-sm font-semibold heading-font uppercase">
                Chamoli Hydro Power Pvt. Ltd.
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="h-1 w-full bg-blue-800" />

      {meta.kind === "bearing" && (
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 pt-6 sm:pt-8">
            <p className="text-gray-500 text-sm sm:text-base">
              Journal Bearings and Thrust Pads – Complete verified by D.P and Ultrasonic Test in-house
            </p>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {meta.kind === "bearing" ? (
          <BearingGrid items={meta.items} />
        ) : (
          <ProductList items={meta.items} category={category} />
        )}
      </div>

      <Footer />
    </div>
  );
}