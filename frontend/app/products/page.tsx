"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Search, SlidersHorizontal } from "lucide-react";
import Footer from "../../components/Footer";
import Header from "../../components/Header";
import PriceTag from "../../components/PriceTag";
import StockBadge from "../../components/StockBadge";
import RatingBadge from "../../components/RatingBadge";
import CompareButton from "../../components/CompareButton";
import { ProductGridSkeleton } from "../../components/Skeleton";
import type { ApiCategory, ApiProduct, ApiProductPage, ApiResponse } from "../../lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

// Products are fetched a page at a time — the first page on load / filter
// change, then more on demand via "Load more".
const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: "", label: "Featured" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

// useSearchParams() needs a Suspense boundary (same pattern as the login page)
export default function ProductsSearchPage() {
  return (
    <Suspense fallback={null}>
      <ProductsSearchInner />
    </Suspense>
  );
}

function ProductsSearchInner() {
  // The header search bar sends people here as /products?q=bush
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") || "";

  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [products, setProducts] = useState<ApiProduct[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const loadMoreAbort = useRef<AbortController | null>(null);

  const [query, setQuery] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);
  const [category, setCategory] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Category list for the filter dropdown — fetched once.
  useEffect(() => {
    fetch(`${API_URL}/api/categories`)
      .then((res) => res.json())
      .then(setCategories)
      .catch(() => {});
  }, []);

  // If the URL's ?q= changes while we're already on this page (e.g. a second
  // search from the header), follow it right away — no debounce needed.
  useEffect(() => {
    setQuery(urlQuery);
    setDebouncedQuery(urlQuery);
  }, [urlQuery]);

  // Debounce the search box — wait 400ms after the user stops typing
  // before it actually triggers a fetch, so every keystroke doesn't
  // hit the server.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 400);
    return () => clearTimeout(timer);
  }, [query]);

  // Filters as a query string (without paging) — shared by the first-page
  // fetch and "Load more" so both always ask for the same thing.
  function filterParams() {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (category) params.set("category", category);
    if (minPrice) params.set("minPrice", minPrice);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (inStock) params.set("inStock", "true");
    if (sort) params.set("sort", sort);
    params.set("pageSize", String(PAGE_SIZE));
    return params;
  }

  // Re-fetch page 1 whenever any filter changes (the debounced query, not
  // the raw one, is what's in this dependency list). The AbortController
  // drops a slow, outdated response if the filters change again meanwhile.
  useEffect(() => {
    const controller = new AbortController();
    loadMoreAbort.current?.abort();

    const params = filterParams();
    params.set("page", "1");

    setProducts(null);
    setError("");
    setPage(1);
    fetch(`${API_URL}/api/products?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data: ApiResponse<ApiProductPage>) => {
        if (data.error) return setError(data.error);
        setProducts(data.items);
        setTotal(data.total);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError("Failed to load products");
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery, category, minPrice, maxPrice, inStock, sort]);

  async function handleLoadMore() {
    const controller = new AbortController();
    loadMoreAbort.current = controller;

    const params = filterParams();
    params.set("page", String(page + 1));

    setLoadingMore(true);
    try {
      const res = await fetch(`${API_URL}/api/products?${params.toString()}`, { signal: controller.signal });
      const data: ApiResponse<ApiProductPage> = await res.json();
      if (data.error) throw new Error(data.error);

      // De-duplicate by id in case a product was added/removed between pages
      setProducts((current) => {
        const prev = current || [];
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...data.items.filter((p) => !seen.has(p.id))];
      });
      setTotal(data.total);
      setPage(data.page);
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) setError("Couldn't load more products. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  const inputClass = "w-full border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:border-blue-800";
  const labelClass = "block mono text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-1.5";

  function clearFilters() {
    setCategory(""); setMinPrice(""); setMaxPrice(""); setInStock(false); setSort("");
  }

  const activeFilterCount = [category, minPrice, maxPrice, inStock].filter(Boolean).length;

  return (
    <div className="min-h-screen bg-white flex flex-col" style={{ fontFamily: "'Inter', sans-serif" }}>
      <Header />

      <div className="bg-gray-50 border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
          <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">
            Product Catalogue
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 heading-font uppercase mb-6">
            Search All Products
          </h1>

          <div className="relative max-w-xl">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, description or SKU…"
              className="w-full border border-gray-300 pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-blue-800 bg-white"
            />
          </div>
        </div>
      </div>
      <div className="h-1 w-full bg-blue-800" />

      <div className="flex-1 max-w-7xl mx-auto w-full px-5 sm:px-8 py-10 sm:py-14">
        <div className="flex flex-col lg:flex-row gap-10">
          {/* Filters */}
          <aside className="lg:w-64 flex-shrink-0">
            <button
              onClick={() => setFiltersOpen((o) => !o)}
              className="lg:hidden flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-gray-700 mb-4"
            >
              <SlidersHorizontal size={14} /> Filters {activeFilterCount > 0 && `(${activeFilterCount})`}
            </button>

            <div className={`${filtersOpen ? "flex" : "hidden"} lg:flex flex-col gap-6`}>
              <div>
                <label className={labelClass}>Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputClass}
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Price Range (₹)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder="Min"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    className={inputClass}
                  />
                  <span className="text-gray-400">–</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Max"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
                In stock only
              </label>

              <div>
                <label className={labelClass}>Sort By</label>
                <select value={sort} onChange={(e) => setSort(e.target.value)} className={inputClass}>
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              {activeFilterCount > 0 && (
                <button onClick={clearFilters} className="text-xs font-semibold text-blue-800 hover:underline text-left">
                  Clear filters
                </button>
              )}
            </div>
          </aside>

          {/* Results */}
          <div className="flex-1 min-w-0">
            {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

            {!products ? (
              <ProductGridSkeleton count={6} />
            ) : products.length === 0 ? (
              <p className="text-sm text-gray-500">No products match your search.</p>
            ) : (
              <>
                <p className="text-sm text-gray-500 mb-6">
                  Showing {products.length} of {total} result{total === 1 ? "" : "s"}
                </p>
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6">
                  {products.map((p) => (
                    <Link
                      key={p.id}
                      href={`/products/${p.category?.slug}/${p.slug}`}
                      className="border border-gray-200 hover:border-blue-800 transition-colors bg-white group"
                    >
                      <div className="aspect-square bg-gray-100 relative overflow-hidden">
                        {p.images?.[0] ? (
                          <Image
                            src={p.images[0].url}
                            alt={p.name}
                            fill
                            sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                            className="object-contain p-4 group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <span className="mono text-[9px] text-gray-300 tracking-widest uppercase">
                              No Image
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="mono text-[10px] text-blue-800 tracking-widest uppercase mb-1">
                          {p.category?.name}
                        </p>
                        <h3 className="font-bold text-gray-900 text-sm heading-font uppercase leading-snug mb-2 group-hover:text-red-600 transition-colors line-clamp-2">
                          {p.name}
                        </h3>
                        <RatingBadge average={p.ratingAvg} count={p.ratingCount} className="mb-1.5" />
                        <div>
                          {p.price ? (
                            <PriceTag price={p.price} mrp={p.mrp} size="sm" />
                          ) : (
                            <span className="text-sm font-bold text-gray-900">Quote on Request</span>
                          )}
                        </div>
                        <StockBadge stock={p.stock} isBuyable={p.isBuyable} className="mt-1.5" />
                        <CompareButton
                          className="mt-2.5"
                          product={{ slug: p.slug, category: p.category?.slug || "", name: p.name, image: p.images?.[0]?.url || null }}
                        />
                      </div>
                    </Link>
                  ))}
                </div>

                {products.length < total && (
                  <div className="text-center mt-10">
                    <button
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="inline-flex items-center justify-center border border-gray-900 text-gray-900 hover:bg-gray-900 hover:text-white disabled:opacity-60 transition-colors text-xs font-semibold tracking-widest uppercase px-8 py-4"
                    >
                      {loadingMore ? "Loading…" : `Load more (${total - products.length} left)`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
