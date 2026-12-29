"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useToast } from "./ToastContext";

// "Compare products" — pick up to 3 products from anywhere on the site and
// see their details side by side on /compare. The picks are kept in this
// browser's localStorage so they survive navigation and reloads.
//
//   const { has, toggle, items } = useCompare();
//   toggle({ slug, category, name, image })

export interface CompareItem {
  slug: string;
  category: string;
  name: string;
  image: string | null;
}

interface CompareContextValue {
  items: CompareItem[];
  has: (slug: string) => boolean;
  toggle: (product: CompareItem) => void;
  remove: (slug: string) => void;
  clear: () => void;
}

const CompareContext = createContext<CompareContextValue | null>(null);

const KEY = "tew-compare";
export const MAX_COMPARE = 3;

function read(): CompareItem[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((p) => p && p.slug && p.category).slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [items, setItems] = useState<CompareItem[]>([]);

  // Load after mount (not during render) so server and client markup match
  useEffect(() => {
    setItems(read());
  }, []);

  // Keep other open tabs in step
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setItems(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const save = useCallback((next: CompareItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage unavailable — the picks just last until the page is closed
    }
  }, []);

  const has = useCallback((slug: string) => items.some((p) => p.slug === slug), [items]);

  const toggle = useCallback(
    (product: CompareItem) => {
      if (items.some((p) => p.slug === product.slug)) {
        save(items.filter((p) => p.slug !== product.slug));
        return;
      }
      if (items.length >= MAX_COMPARE) {
        toast.info(`You can compare up to ${MAX_COMPARE} products. Remove one first.`);
        return;
      }
      save([
        ...items,
        { slug: product.slug, category: product.category, name: product.name, image: product.image || null },
      ]);
    },
    [items, save, toast]
  );

  const remove = useCallback((slug: string) => save(items.filter((p) => p.slug !== slug)), [items, save]);
  const clear = useCallback(() => save([]), [save]);

  const value = useMemo(() => ({ items, has, toggle, remove, clear }), [items, has, toggle, remove, clear]);

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error("useCompare must be used inside <CompareProvider>");
  return ctx;
}
