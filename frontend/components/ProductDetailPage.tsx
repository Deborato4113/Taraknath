"use client";

import { useState, useEffect, useRef } from "react";
import type { MouseEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, ShoppingCart, Minus, Plus } from "lucide-react";
import { useCart } from "./CartContext";
import { useSession } from "next-auth/react";
import { useRouter, usePathname } from "next/navigation";
import Header from "./Header";
import WishlistButton from "./WishlistButton";
import PincodeDeliveryEstimate from "./PincodeDeliveryEstimate";
import RelatedProducts from "./RelatedProducts";
import ReviewsSection from "./ReviewsSection";
import StarRating from "./StarRating";
import PriceTag, { discountPercent } from "./PriceTag";
import StockBadge from "./StockBadge";
import { useToast } from "./ToastContext";
import CompareButton from "./CompareButton";
import RecentlyViewed from "./RecentlyViewed";
import { recordRecentlyViewed } from "../lib/recentlyViewed";
import type { ApiResponse, Product, ReviewSummary, WishlistEntry } from "../lib/types";

export default function ProductDetailPage({
  item,
  category,
  categoryName,
  prevSlug,
  nextSlug,
  relatedItems,
}: {
  item: Product;
  category: string;
  categoryName: string;
  prevSlug: string | null;
  nextSlug: string | null;
  relatedItems: Product[];
}) {
  const thumbs = item.images?.length ? item.images : item.image ? [item.image] : [];
  const [activeThumb, setActiveThumb] = useState(0);
  const [showZoom, setShowZoom] = useState(false);
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const { cart, addToCart, updateQuantity, removeItem } = useCart();
  const toast = useToast();
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [updatingQty, setUpdatingQty] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const [ratingSummary, setRatingSummary] = useState<Pick<ReviewSummary, "average" | "count"> | null>(null);

  // The cart line for THIS product, if it's already in the cart. Derived from
  // the shared cart state (not a local flag) so the quantity stepper also
  // shows up after a page reload, and stays in sync with the cart page.
  const cartLine = cart.items.find((l) => l.product.id === item.id);

  // Stock is null when unknown (e.g. older cached data) — only treat the
  // product as unavailable when we positively know it's at zero.
  const outOfStock = item.stock !== null && item.stock < 1;
  const atMaxQty = item.stock !== null && !!cartLine && cartLine.quantity >= item.stock;

  // Remember this product for the "Recently viewed" row (this browser only)
  useEffect(() => {
    recordRecentlyViewed({
      slug: item.slug,
      category,
      name: item.name,
      image: thumbs[0] || null,
      price: item.price ?? null,
      mrp: item.mrp ?? null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.slug]);

  // Phone-only sticky "Add to cart" bar. It appears once the real buttons
  // have scrolled off the TOP of the screen (not while they're still below
  // the fold), and disappears again when they come back into view.
  const actionsRef = useRef<HTMLDivElement>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [item.isBuyable]);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/wishlist")
      .then((res) => res.json())
      .then((list: ApiResponse<WishlistEntry[]>) => {
        if (Array.isArray(list)) setWishlisted(list.some((w) => w.productId === item.id));
      })
      .catch(() => {});
  }, [status, item.id]);

  useEffect(() => {
    fetch(`/api/reviews?productId=${item.id}`)
      .then((res) => res.json())
      .then((data: ApiResponse<ReviewSummary>) => {
        if (data && typeof data.average === "number") {
          setRatingSummary({ average: data.average, count: data.count });
        }
      })
      .catch(() => {});
  }, [item.id]);

  async function handleAddToCart() {
    if (status !== "authenticated") {
      router.push(`/login?callbackUrl=${encodeURIComponent(pathname || "/")}`);
      return;
    }
    setAdding(true);
    const res = await addToCart(item.id, 1);
    setAdding(false);
    if (res.ok) {
      setAdded(true);
      setTimeout(() => setAdded(false), 2000);
      toast.success("Added to cart", { action: { label: "View cart", href: "/cart" } });
    } else {
      toast.error(res.error || "Couldn't add this to your cart. Please try again.");
    }
  }

  // Stepper handler. Going below 1 removes the item from the cart (like
  // Amazon/Flipkart), which swaps the stepper back to "Add to Cart".
  async function changeQty(delta: 1 | -1) {
    if (!cartLine || updatingQty) return;
    setUpdatingQty(true);
    const next = cartLine.quantity + delta;
    const res = next < 1 ? await removeItem(cartLine.id) : await updateQuantity(cartLine.id, next);
    setUpdatingQty(false);
    if (!res.ok) toast.error(res.error || "Couldn't update your cart. Please try again.");
    else if (next < 1) toast.info("Removed from cart");
  }

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPosition({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    });
  };

  // prevSlug/nextSlug are null at the ends of the category's product list

  return (
    <div className="min-h-screen bg-white">
      {/* Top bar */}
      <Header />
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3">
        <Link
          href={`/products/${category}`}
          className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-gray-500 hover:text-red-600 transition-colors"
        >
          <ArrowLeft size={14} /> Back to {categoryName}
        </Link>
      </div>

      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3 border-b border-gray-100">
        <p className="text-xs text-gray-400 mono">
          <Link href="/" className="hover:text-red-600">Home</Link>
          <span className="mx-2">/</span>
          <Link href={`/products/${category}`} className="hover:text-red-600">{categoryName}</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-700">{item.name}</span>
        </p>
      </div>

      {/* Main content */}
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 pb-16 overflow-x-hidden">
        <div className="grid lg:grid-cols-2 gap-8 xl:gap-14 items-start">

          {/* LEFT — thumbnails + main image */}
          <div className="flex flex-col-reverse sm:flex-row gap-3 min-w-0 w-full">
            {/* Thumbnail strip — horizontal scroll on mobile, vertical column on sm+ */}
            {thumbs.length > 1 && (
              <div
                className="flex sm:flex-col gap-2 flex-shrink-0 overflow-x-auto sm:overflow-x-visible sm:overflow-y-auto pb-1 sm:pb-0"
                style={{ maxHeight: "440px", scrollbarWidth: "thin" }}
              >
                {thumbs.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveThumb(i)}
                    className={`w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] flex-shrink-0 relative overflow-hidden border-2 transition-all ${
                      activeThumb === i
                        ? "border-red-600 shadow-sm scale-105"
                        : "border-gray-200 hover:border-gray-400"
                    }`}
                  >
                    <Image src={img} alt={`${item.name} view ${i + 1}`} fill sizes="56px" className="object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Main image */}
            <div className="flex-1 relative min-w-0">
              <div
                className="bg-gray-100 border border-gray-200 relative overflow-hidden sm:cursor-crosshair w-full h-[300px] sm:h-[380px] lg:h-[440px]"
                onMouseEnter={() => setShowZoom(true)}
                onMouseLeave={() => setShowZoom(false)}
                onMouseMove={handleMouseMove}
              >
                {thumbs.length > 0 ? (
                  <Image
                    src={thumbs[activeThumb]}
                    alt={item.name}
                    fill
                    sizes="(max-width: 640px) 100vw, 600px"
                    className="object-contain p-4 pointer-events-none"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="mono text-[11px] text-gray-300 tracking-widest uppercase">
                      Image Placeholder
                    </span>
                  </div>
                )}

                {/* Lens (desktop only) */}
                {showZoom && thumbs.length > 0 && (
                  <div
                    className="absolute w-20 h-20 border-2 border-red-500 bg-red-500/10 pointer-events-none hidden sm:block"
                    style={{
                      left: `calc(${position.x}% - 40px)`,
                      top: `calc(${position.y}% - 40px)`,
                    }}
                  />
                )}

                {/* Left arrow */}
                {thumbs.length > 1 && activeThumb > 0 && (
                  <button
                    onClick={() => setActiveThumb((i) => i - 1)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 hover:bg-white shadow-md flex items-center justify-center text-gray-700 hover:text-red-600 transition-all z-20"
                    aria-label="Previous image"
                  >
                    <ChevronLeft size={20} />
                  </button>
                )}

                {/* Right arrow */}
                {thumbs.length > 1 && activeThumb < thumbs.length - 1 && (
                  <button
                    onClick={() => setActiveThumb((i) => i + 1)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 hover:bg-white shadow-md flex items-center justify-center text-gray-700 hover:text-red-600 transition-all z-20"
                    aria-label="Next image"
                  >
                    <ChevronRight size={20} />
                  </button>
                )}
              </div>

              {/* Zoom panel — floats to the right of the entire left column */}
              {showZoom && thumbs.length > 0 && (
                <div
                  className="absolute top-0 w-[380px] h-[440px] bg-white border border-gray-200 shadow-2xl overflow-hidden z-30 pointer-events-none hidden xl:block"
                  style={{ left: "calc(100% + 16px)" }}
                >
                  <img
                    src={thumbs[activeThumb]}
                    alt="zoom"
                    style={{
                      position: "absolute",
                      width: "300%",
                      height: "300%",
                      maxWidth: "none",
                      left: `-${position.x * 2}%`,
                      top: `-${position.y * 2}%`,
                      objectFit: "contain",
                      pointerEvents: "none",
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* RIGHT — product info */}
          <div className="flex flex-col min-w-0">
            <p className="mono text-[10px] text-blue-800 tracking-widest uppercase mb-2">
              {item.tag}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase leading-tight mb-2">
              {item.name}
            </h1>

            {ratingSummary && ratingSummary.count > 0 && (
              <a href="#reviews" className="inline-flex items-center gap-2 mb-2 hover:opacity-80">
                <StarRating value={ratingSummary.average} size={14} />
                <span className="text-xs text-gray-500">
                  {ratingSummary.average.toFixed(1)} ({ratingSummary.count} review{ratingSummary.count === 1 ? "" : "s"})
                </span>
              </a>
            )}

            <p className="text-xs text-gray-400 mono mb-5">
              Manufactured by Taraknath Engineering Works · ISO 9001:2015
            </p>

            <div className="h-px bg-gray-200 mb-5" />

            <h2 className="text-xs font-bold tracking-widest uppercase text-gray-900 mb-2">
              Product Description
            </h2>
            <p className="text-gray-600 text-sm leading-relaxed mb-5">{item.desc}</p>

            {item.isBuyable && (
              <div className="mb-5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <PriceTag price={item.price} mrp={item.mrp} size="lg" />
                  <span className="text-xs text-gray-400 mono uppercase">Inclusive of taxes</span>
                </div>
                {discountPercent(item.price, item.mrp) > 0 && (
                  <p className="text-sm text-green-700 font-semibold mt-1">
                    You save ₹{(Number(item.mrp) - Number(item.price)).toLocaleString("en-IN")}
                  </p>
                )}
                <StockBadge stock={item.stock} isBuyable={item.isBuyable} showInStock className="mt-2" />
              </div>
            )}

            <div className="h-px bg-gray-200 mb-5" />

            <div className="space-y-3 mb-7">
              {[
                ["Manufacturer", "Taraknath Engineering Works"],
                ["Certification", "ISO 9001:2015"],
                ["Category", categoryName],
                ["Project Tag", item.tag],
              ].map(([label, val]) => (
                <div key={label} className="flex gap-3 text-sm">
                  <span className="font-semibold text-gray-900 w-32 flex-shrink-0">{label}</span>
                  <span className="text-gray-500">{val}</span>
                </div>
              ))}
            </div>

            {item.isBuyable && <PincodeDeliveryEstimate />}

            {item.isBuyable && (
              <div ref={actionsRef} className="flex flex-wrap items-center gap-3 mb-3">
                {outOfStock ? (
                  <button
                    disabled
                    className="inline-flex items-center justify-center gap-2 bg-gray-200 text-gray-500 cursor-not-allowed text-xs font-semibold tracking-widest uppercase px-7 py-4"
                  >
                    Out of Stock
                  </button>
                ) : cartLine && !added ? (
                  <div className="inline-flex items-stretch border border-blue-800">
                    <button
                      onClick={() => changeQty(-1)}
                      disabled={updatingQty}
                      className="w-12 flex items-center justify-center text-blue-800 hover:bg-blue-50 disabled:opacity-50 transition-colors"
                      aria-label={cartLine.quantity === 1 ? "Remove from cart" : "Decrease quantity"}
                    >
                      <Minus size={16} />
                    </button>
                    <span className="min-w-[3.5rem] px-3 flex flex-col items-center justify-center border-x border-blue-800 leading-tight">
                      <span className="text-base font-bold text-gray-900">{cartLine.quantity}</span>
                      <span className="text-[9px] tracking-widest uppercase text-gray-400">in cart</span>
                    </span>
                    <button
                      onClick={() => changeQty(1)}
                      disabled={updatingQty || atMaxQty}
                      title={atMaxQty ? "That's all we have in stock" : undefined}
                      className="w-12 flex items-center justify-center text-blue-800 hover:bg-blue-50 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
                      aria-label="Increase quantity"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                ) : (
                  <button
                    // During the 2s "Added to Cart ✓" confirmation, clicks are ignored
                    // (the stepper takes over right after) but the button keeps full
                    // colour instead of looking disabled.
                    onClick={added ? undefined : handleAddToCart}
                    disabled={adding}
                    className="inline-flex items-center justify-center gap-2 bg-blue-800 hover:bg-blue-900 disabled:opacity-60 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-7 py-4"
                  >
                    <ShoppingCart size={15} />
                    {added ? "Added to Cart ✓" : adding ? "Adding..." : "Add to Cart"}
                  </button>
                )}

                {cartLine && (
                  <Link
                    href="/cart"
                    className="inline-flex items-center justify-center gap-2 text-xs font-semibold tracking-widest uppercase text-blue-800 border border-blue-800 hover:bg-blue-800 hover:text-white transition-colors px-7 py-4"
                  >
                    Go to Cart →
                  </Link>
                )}

                <WishlistButton
                  productId={item.id}
                  saved={wishlisted}
                  size={20}
                  className="border border-gray-200 hover:border-red-300 px-4 py-4"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/contact?category=${encodeURIComponent(category)}&product=${encodeURIComponent(item.name)}`}
                className="inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-7 py-4"
              >
                Help
              </Link>
              <Link
                href={`/quote-request?productId=${item.id}&productName=${encodeURIComponent(item.name)}`}
                className="inline-flex items-center justify-center gap-2 text-xs font-semibold tracking-widest uppercase text-gray-700 border border-gray-300 hover:border-gray-900 transition-colors px-7 py-4"
              >
                Request Bulk Quote
              </Link>
              {!item.isBuyable && (
                <WishlistButton
                  productId={item.id}
                  saved={wishlisted}
                  size={20}
                  className="border border-gray-200 hover:border-red-300 px-4 py-4"
                />
              )}
            </div>

            <CompareButton
              product={{ slug: item.slug, category, name: item.name, image: thumbs[0] || null }}
              className="mt-5"
            />

            {/* Prev / Next navigation */}
            <div className="flex gap-3 mt-6 pt-6 border-t border-gray-100">
              {prevSlug ? (
                <Link
                  href={`/products/${category}/${prevSlug}`}
                  className="flex-1 inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-gray-600 border border-gray-200 px-4 py-3 hover:border-red-600 hover:text-red-600 transition-colors"
                >
                  <ChevronLeft size={14} /> Previous
                </Link>
              ) : <div className="flex-1" />}

              {nextSlug && (
                <Link
                  href={`/products/${category}/${nextSlug}`}
                  className="flex-1 inline-flex items-center justify-end gap-2 text-xs font-semibold tracking-widest uppercase text-gray-600 border border-gray-200 px-4 py-3 hover:border-red-600 hover:text-red-600 transition-colors"
                >
                  Next <ChevronRight size={14} />
                </Link>
              )}
            </div>
          </div>
        </div>

        <ReviewsSection productId={item.id} />

        <RelatedProducts title="You May Also Like" items={relatedItems} categorySlug={category} />

        <RecentlyViewed excludeSlug={item.slug} />
      </div>

      {/* Sticky add-to-cart bar — phones only */}
      {item.isBuyable && (
        <>
          <div className="h-16 md:hidden" aria-hidden="true" />
          <div
            className={`md:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3 transition-transform duration-200 ${
              showStickyBar ? "translate-y-0" : "translate-y-full pointer-events-none"
            }`}
            aria-hidden={!showStickyBar}
          >
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-gray-500 truncate">{item.name}</p>
              <PriceTag price={item.price} mrp={item.mrp} size="sm" />
            </div>

            {outOfStock ? (
              <span className="bg-gray-200 text-gray-500 text-xs font-semibold tracking-widest uppercase px-5 py-3">
                Out of Stock
              </span>
            ) : cartLine && !added ? (
              <div className="inline-flex items-stretch border border-blue-800">
                <button
                  onClick={() => changeQty(-1)}
                  disabled={updatingQty}
                  tabIndex={showStickyBar ? 0 : -1}
                  className="w-10 flex items-center justify-center text-blue-800 hover:bg-blue-50 disabled:opacity-50"
                  aria-label={cartLine.quantity === 1 ? "Remove from cart" : "Decrease quantity"}
                >
                  <Minus size={15} />
                </button>
                <span className="min-w-[2.5rem] px-2 flex items-center justify-center border-x border-blue-800 text-sm font-bold text-gray-900">
                  {cartLine.quantity}
                </span>
                <button
                  onClick={() => changeQty(1)}
                  disabled={updatingQty || atMaxQty}
                  tabIndex={showStickyBar ? 0 : -1}
                  className="w-10 flex items-center justify-center text-blue-800 hover:bg-blue-50 disabled:opacity-40"
                  aria-label="Increase quantity"
                >
                  <Plus size={15} />
                </button>
              </div>
            ) : (
              <button
                onClick={added ? undefined : handleAddToCart}
                disabled={adding}
                tabIndex={showStickyBar ? 0 : -1}
                className="inline-flex items-center justify-center gap-2 bg-blue-800 hover:bg-blue-900 disabled:opacity-60 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-5 py-3"
              >
                <ShoppingCart size={14} />
                {added ? "Added ✓" : adding ? "Adding..." : "Add to Cart"}
              </button>
            )}

            {cartLine && (
              <Link
                href="/cart"
                tabIndex={showStickyBar ? 0 : -1}
                className="text-xs font-semibold tracking-widest uppercase text-blue-800 whitespace-nowrap"
              >
                Cart →
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}