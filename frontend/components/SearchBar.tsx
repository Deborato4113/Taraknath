"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Search, X, Loader2 } from "lucide-react";
import PriceTag from "./PriceTag";
import type { ApiProduct, ApiResponse } from "../lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const MIN_CHARS = 2;
const MAX_SUGGESTIONS = 6;

// Header search: a magnifier button that opens a full-width search panel
// under the header with live product suggestions (name, category, price,
// thumbnail) — the Amazon/Flipkart pattern. Enter, or the "See all results"
// row, goes to /products?q=… which runs the full filterable search page.
//
// Keyboard: ↑/↓ move through suggestions, Enter opens the highlighted one
// (or runs the full search if none is highlighted), Esc closes.
export default function SearchBar() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ApiProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1); // -1 = nothing highlighted

  const trimmed = query.trim();
  const showResults = trimmed.length >= MIN_CHARS;

  // Focus the input whenever the panel opens
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Debounced suggestion fetch. The AbortController cancels the previous
  // request when the user keeps typing, so a slow earlier response can never
  // overwrite the results of a newer query.
  useEffect(() => {
    if (!showResults) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${API_URL}/api/products?q=${encodeURIComponent(trimmed)}&limit=${MAX_SUGGESTIONS}`, {
        signal: controller.signal,
      })
        .then((res) => res.json())
        .then((data: ApiResponse<ApiProduct[]>) => {
          setResults(Array.isArray(data) ? data.slice(0, MAX_SUGGESTIONS) : []);
          setActiveIdx(-1);
          setLoading(false);
        })
        .catch((err) => {
          if (err.name !== "AbortError") setLoading(false);
        });
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, showResults]);

  function close() {
    setOpen(false);
  }

  function goToProduct(p: ApiProduct) {
    close();
    router.push(`/products/${p.category?.slug}/${p.slug}`);
  }

  function goToFullSearch() {
    if (!trimmed) return;
    close();
    router.push(`/products?q=${encodeURIComponent(trimmed)}`);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIdx >= 0 && results[activeIdx]) goToProduct(results[activeIdx]);
      else goToFullSearch();
    }
  }

  return (
    <div ref={rootRef}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close search" : "Search products"}
        aria-expanded={open}
        className="text-gray-600 hover:text-red-600 transition-colors"
      >
        {open ? <X size={19} /> : <Search size={19} />}
      </button>

      {open && (
        // normal-case/tracking-normal/font-normal: on desktop this panel sits inside
        // the header's <nav>, which sets uppercase + wide letter-spacing — reset them
        // here (same trick the account dropdown uses).
        <div className="absolute left-0 right-0 top-full bg-white border-t border-gray-200 shadow-lg normal-case tracking-normal font-normal text-sm">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 py-4">
            <div className="relative">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search products by name, description or SKU…"
                role="combobox"
                aria-expanded={showResults}
                aria-controls="search-suggestions"
                aria-autocomplete="list"
                className="w-full border border-gray-300 pl-10 pr-10 py-3 text-sm focus:outline-none focus:border-blue-800"
              />
              {loading && (
                <Loader2 size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
              )}
            </div>

            {showResults && !loading && (
              <ul id="search-suggestions" role="listbox" className="mt-3 border border-gray-200 divide-y divide-gray-100 max-h-[60vh] overflow-y-auto">
                {results.length === 0 ? (
                  <li className="px-4 py-5 text-sm text-gray-500">
                    No products match &ldquo;{trimmed}&rdquo;. Try a different word, or{" "}
                    <button onClick={goToFullSearch} className="text-blue-800 font-semibold hover:underline">
                      open the full search
                    </button>
                    .
                  </li>
                ) : (
                  <>
                    {results.map((p, i) => (
                      <li key={p.id} role="option" aria-selected={i === activeIdx}>
                        <button
                          onClick={() => goToProduct(p)}
                          onMouseEnter={() => setActiveIdx(i)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                            i === activeIdx ? "bg-gray-50" : "bg-white"
                          }`}
                        >
                          <span className="w-11 h-11 flex-shrink-0 bg-gray-100 border border-gray-200 relative overflow-hidden">
                            {p.images?.[0]?.url && (
                              <Image src={p.images[0].url} alt="" fill sizes="44px" className="object-contain p-1" />
                            )}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-gray-900 heading-font uppercase truncate">
                              {p.name}
                            </span>
                            <span className="block mono text-[10px] text-blue-800 tracking-widest uppercase">
                              {p.category?.name}
                            </span>
                          </span>
                          {p.isBuyable && p.price != null ? (
                            <PriceTag price={p.price} mrp={p.mrp} size="sm" />
                          ) : (
                            <span className="text-[11px] text-gray-400 whitespace-nowrap">Quote on request</span>
                          )}
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        onClick={goToFullSearch}
                        className="w-full px-4 py-3 text-left text-xs font-semibold tracking-widest uppercase text-blue-800 hover:bg-gray-50"
                      >
                        See all results for &ldquo;{trimmed}&rdquo; →
                      </button>
                    </li>
                  </>
                )}
              </ul>
            )}

            {!showResults && (
              <p className="mt-3 text-xs text-gray-400">
                Type at least {MIN_CHARS} characters — try &ldquo;bush&rdquo;, &ldquo;capstan&rdquo; or a SKU.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
