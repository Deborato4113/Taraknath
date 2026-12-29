"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { X, Minus, Plus, Trash2, ShoppingCart } from "lucide-react";
import { useCart } from "./CartContext";
import { useToast } from "./ToastContext";
import type { CartLine } from "../lib/types";

// Slide-out cart drawer, opened from the header cart icon. Mounted once in
// the root layout. Shows the same cart as /cart (it reads the shared
// CartContext), with quick quantity / remove controls and checkout buttons.
export default function MiniCart() {
  const { cart, itemCount, drawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();
  const { status } = useSession();
  const toast = useToast();
  const pathname = usePathname();

  // Navigating anywhere closes the drawer
  useEffect(() => {
    closeDrawer();
  }, [pathname, closeDrawer]);

  // Esc to close, and stop the page behind from scrolling while it's open
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen, closeDrawer]);

  async function changeQty(line: CartLine, delta: 1 | -1) {
    const next = line.quantity + delta;
    const res = next < 1 ? await removeItem(line.id) : await updateQuantity(line.id, next);
    if (!res.ok) toast.error(res.error || "Couldn't update your cart");
  }

  async function remove(line: CartLine) {
    const res = await removeItem(line.id);
    if (res.ok) toast.info(`Removed ${line.product.name}`);
    else toast.error(res.error || "Couldn't remove that item");
  }

  const loggedIn = status === "authenticated";

  return (
    // `invisible` (visibility:hidden) when closed takes the offscreen panel's
    // links/buttons out of the tab order; the visibility transition is
    // delayed so the slide-out animation still plays before it hides.
    <div className={`fixed inset-0 z-[90] transition-[visibility] duration-300 ${drawerOpen ? "visible" : "invisible"}`}>
      {/* Backdrop */}
      <div
        onClick={closeDrawer}
        className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${drawerOpen ? "opacity-100" : "opacity-0"}`}
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={`absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl flex flex-col transition-transform duration-300 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 className="text-base font-bold text-gray-900 heading-font uppercase">
            Your Cart {itemCount > 0 && <span className="text-gray-400 font-normal">({itemCount})</span>}
          </h2>
          <button onClick={closeDrawer} aria-label="Close cart" className="text-gray-500 hover:text-red-600">
            <X size={20} />
          </button>
        </div>

        {!loggedIn ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8 gap-4">
            <ShoppingCart size={36} className="text-gray-300" />
            <p className="text-sm text-gray-600">Log in to see the items in your cart.</p>
            <Link
              href={`/login?callbackUrl=${encodeURIComponent(pathname || "/")}`}
              className="bg-red-600 hover:bg-red-700 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-7 py-3.5"
            >
              Log In
            </Link>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-8 gap-4">
            <ShoppingCart size={36} className="text-gray-300" />
            <p className="text-sm text-gray-600">Your cart is empty.</p>
            <Link
              href="/products"
              className="border border-gray-300 hover:border-gray-900 transition-colors text-gray-700 text-xs font-semibold tracking-widest uppercase px-7 py-3.5"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto divide-y divide-gray-100 px-5">
              {cart.items.map((line) => {
                const atMax = typeof line.product.stock === "number" && line.quantity >= line.product.stock;
                return (
                  <li key={line.id} className="flex gap-4 py-4">
                    <div className="w-16 h-16 flex-shrink-0 bg-gray-100 border border-gray-200 relative overflow-hidden">
                      {line.product.image && (
                        <Image
                          src={line.product.image}
                          alt={line.product.name}
                          fill
                          sizes="64px"
                          className="object-contain p-1.5"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <Link
                        href={line.product.categorySlug ? `/products/${line.product.categorySlug}/${line.product.slug}` : "/cart"}
                        className="block text-sm font-semibold text-gray-900 heading-font uppercase leading-snug line-clamp-2 hover:text-red-600"
                      >
                        {line.product.name}
                      </Link>
                      <p className="text-xs text-gray-500 mt-0.5">
                        ₹{Number(line.product.price).toLocaleString("en-IN")} each
                      </p>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center border border-gray-300">
                          <button
                            onClick={() => changeQty(line, -1)}
                            className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100"
                            aria-label={line.quantity === 1 ? "Remove item" : "Decrease quantity"}
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-8 text-center text-sm font-semibold">{line.quantity}</span>
                          <button
                            onClick={() => changeQty(line, 1)}
                            disabled={atMax}
                            className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent"
                            aria-label="Increase quantity"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <span className="text-sm font-bold text-gray-900">
                          ₹{(Number(line.product.price) * line.quantity).toLocaleString("en-IN")}
                        </span>
                      </div>
                      {atMax && <p className="text-[11px] text-amber-600 mt-1">Max available stock reached</p>}
                    </div>
                    <button
                      onClick={() => remove(line)}
                      aria-label={`Remove ${line.product.name}`}
                      className="text-gray-400 hover:text-red-600 self-start mt-0.5"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-gray-200 px-5 py-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Subtotal</span>
                <span className="text-lg font-bold text-gray-900 heading-font">
                  ₹{Number(cart.subtotal).toLocaleString("en-IN")}
                </span>
              </div>
              <p className="text-[11px] text-gray-400">Discount codes are applied at checkout.</p>
              <div className="grid grid-cols-2 gap-3">
                <Link
                  href="/cart"
                  className="text-center border border-blue-800 text-blue-800 hover:bg-blue-800 hover:text-white transition-colors text-xs font-semibold tracking-widest uppercase py-3.5"
                >
                  View Cart
                </Link>
                <Link
                  href="/checkout"
                  className="text-center bg-red-600 hover:bg-red-700 transition-colors text-white text-xs font-semibold tracking-widest uppercase py-3.5"
                >
                  Checkout
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
