"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { ReactNode } from "react";
import { useSession } from "next-auth/react";
import type { Cart } from "../lib/types";

interface CartActionResult {
  ok: boolean;
  error?: string;
}

interface CartContextValue {
  cart: Cart;
  loading: boolean;
  itemCount: number;
  refreshCart: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => Promise<CartActionResult>;
  updateQuantity: (itemId: string, quantity: number) => Promise<CartActionResult>;
  removeItem: (itemId: string) => Promise<CartActionResult>;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const [cart, setCart] = useState<Cart>({ items: [], subtotal: 0 });
  const [loading, setLoading] = useState(false);
  // Slide-out mini-cart (components/MiniCart.tsx) — opened from the header's
  // cart icon, closed on route change or Esc.
  const [drawerOpen, setDrawerOpen] = useState(false);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const refreshCart = useCallback(async () => {
    if (status !== "authenticated") {
      setCart({ items: [], subtotal: 0 });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/cart");
      if (res.ok) setCart(await res.json());
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  async function addToCart(productId: string, quantity = 1): Promise<CartActionResult> {
    const res = await fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, quantity }),
    });
    const data = await res.json();
    if (res.ok) setCart(data);
    return { ok: res.ok, error: data?.error };
  }

  async function updateQuantity(itemId: string, quantity: number): Promise<CartActionResult> {
    const res = await fetch(`/api/cart/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
    const data = await res.json();
    if (res.ok) setCart(data);
    return { ok: res.ok, error: data?.error };
  }

  async function removeItem(itemId: string): Promise<CartActionResult> {
    const res = await fetch(`/api/cart/${itemId}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) setCart(data);
    return { ok: res.ok, error: data?.error };
  }

  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        itemCount,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
        drawerOpen,
        openDrawer,
        closeDrawer,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
