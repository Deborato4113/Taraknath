"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Check, Lock, Tag } from "lucide-react";
import type { ApiResponse, AppliedCoupon, CouponOffer } from "../lib/types";

// How often the list is checked again while the customer is on the page.
const REFRESH_MS = 30_000;
// Longer lists start folded, with a "View all" button.
const FOLDED_COUNT = 3;

// The coupon currently taking money off this order.
export type ChosenCoupon = Pick<AppliedCoupon, "code" | "discount" | "message">;

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function headline(o: CouponOffer): string {
  if (o.type === "FLAT") return `Flat ${rupees(o.value)} off`;
  return `${o.value}% off${o.maxDiscount !== null ? ` up to ${rupees(o.maxDiscount)}` : ""}`;
}

function conditions(o: CouponOffer): string {
  const parts = [o.minOrderValue ? `On orders of ${rupees(o.minOrderValue)} or more` : "On any order"];
  if (o.expiresAt) {
    const until = new Date(o.expiresAt).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    });
    parts.push(`Valid till ${until}`);
  }
  return parts.join(" · ");
}

// The "Discount Code" part of checkout: a box to type a code, and the list of
// every coupon the shop is running. Coupons the cart is too small for are
// shown faded, with how much more is needed.
//
// The list comes from the database each time, and is fetched again when the
// cart total changes, when the customer returns to this tab, every
// REFRESH_MS, and when refreshKey changes. If the applied coupon has been
// changed or removed by then, the order total is corrected straight away.
export default function CouponPicker({
  subtotal,
  coupon,
  onChange,
  refreshKey = 0,
}: {
  subtotal: number;
  coupon: ChosenCoupon | null;
  onChange: (coupon: ChosenCoupon | null) => void;
  refreshKey?: number;
}) {
  const [offers, setOffers] = useState<CouponOffer[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);

  // The newest values, readable inside the timer and fetch callbacks.
  const latest = useRef({ coupon, onChange });
  useEffect(() => {
    latest.current = { coupon, onChange };
  });

  const requestNo = useRef(0);

  const loadOffers = useCallback(async () => {
    const thisRequest = ++requestNo.current;
    // The coupon applied when we asked. One applied while we wait for the
    // answer is newer than the answer, so it's left alone.
    const applied = latest.current.coupon;
    try {
      const res = await fetch(`/api/coupons/available?subtotal=${subtotal}`, { cache: "no-store" });
      const data: ApiResponse<CouponOffer[]> = await res.json();
      // If the list can't be loaded, keep what we have: typing a code still works.
      if (!res.ok || thisRequest !== requestNo.current) return;
      setOffers(data);

      const { coupon: current, onChange: change } = latest.current;
      if (!current || current.code !== applied?.code) return;

      const offer = data.find((o) => o.code === current.code);
      if (offer?.eligible) {
        if (offer.discount !== current.discount || offer.message !== current.message) {
          change({ code: offer.code, discount: offer.discount, message: offer.message });
        }
      } else {
        change(null);
        setMessage(
          offer
            ? `${current.code} was removed. Add ${rupees(offer.amountNeeded)} more to use it again.`
            : `${current.code} was removed because it's no longer available.`
        );
      }
    } catch {
      // Offline or the server is waking up; the next refresh tries again.
    }
  }, [subtotal]);

  useEffect(() => {
    loadOffers();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") loadOffers();
    };
    const timer = setInterval(refreshIfVisible, REFRESH_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [loadOffers, refreshKey]);

  function applyOffer(o: CouponOffer) {
    setMessage("");
    setInput("");
    onChange({ code: o.code, discount: o.discount, message: o.message });
  }

  function removeCoupon() {
    setMessage("");
    setInput("");
    onChange(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!input.trim()) return;
    setMessage("");
    setChecking(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: input.trim(), subtotal }),
      });
      const data: AppliedCoupon | { valid?: false; message?: string } = await res.json();

      if (!res.ok || !data.valid) {
        setMessage(data.message || "Invalid coupon code");
      } else {
        setInput("");
        onChange({ code: data.code, discount: data.discount, message: data.message });
      }
    } catch {
      setMessage("Could not validate coupon. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  const visible = showAll ? offers || [] : (offers || []).slice(0, FOLDED_COUNT);
  const hiddenCount = (offers?.length || 0) - FOLDED_COUNT;
  // Offers arrive sorted, so the first one saves the most, if it's usable.
  const usableCount = (offers || []).filter((o) => o.eligible).length;
  const bestCode = usableCount > 1 ? offers?.[0].code : null;

  return (
    <div className="mb-8">
      <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-3">Discount Code</p>

      {coupon ? (
        <div className="flex items-center justify-between gap-3 border border-green-200 bg-green-50 px-4 py-3">
          <p className="text-sm text-green-800">
            <span className="font-mono font-semibold">{coupon.code}</span> — {coupon.message}
            <span className="block text-xs mt-0.5">You save {rupees(coupon.discount)} on this order</span>
          </p>
          <button
            type="button"
            onClick={removeCoupon}
            className="text-xs font-semibold text-gray-600 hover:text-red-600 uppercase tracking-widest"
          >
            Remove
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex gap-3">
          <input
            aria-label="Coupon code"
            placeholder="Enter coupon code"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 min-w-0 border border-gray-300 px-4 py-3 text-sm uppercase placeholder:normal-case focus:outline-none focus:border-blue-800"
          />
          <button
            type="submit"
            disabled={checking || !input.trim()}
            className="inline-flex items-center justify-center gap-2 border border-gray-900 text-gray-900 hover:bg-gray-900 hover:text-white disabled:opacity-50 transition-colors text-xs font-semibold tracking-widest uppercase px-6 py-3"
          >
            {checking ? "Checking..." : "Apply"}
          </button>
        </form>
      )}
      <p role="status" className={message ? "text-red-600 text-sm mt-2" : "sr-only"}>
        {message}
      </p>

      {offers && offers.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-900 mb-2">Available offers</p>
          <ul className="border border-gray-200 divide-y divide-gray-200">
            {visible.map((o) => {
              const isApplied = coupon?.code === o.code;
              return (
                <li
                  key={o.code}
                  className={`flex items-center justify-between gap-4 px-4 py-3 ${o.eligible ? "bg-white" : "bg-gray-50"}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {o.eligible ? (
                      <Tag size={16} aria-hidden="true" className="mt-1 flex-shrink-0 text-green-700" />
                    ) : (
                      <Lock size={16} aria-hidden="true" className="mt-1 flex-shrink-0 text-gray-400" />
                    )}
                    <div className="min-w-0">
                      {/* Only this part fades: how to unlock it stays easy to read. */}
                      <div className={o.eligible ? "" : "opacity-50"}>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-mono text-xs font-semibold text-gray-900 border border-dashed border-gray-400 px-2 py-0.5 break-all">
                            {o.code}
                          </span>
                          <span className="text-sm font-semibold text-gray-900">{headline(o)}</span>
                          {o.code === bestCode && (
                            <span className="text-[10px] font-semibold uppercase tracking-wide bg-green-100 text-green-800 px-1.5 py-0.5">
                              Best offer
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-gray-600 mt-1">{conditions(o)}</p>
                      </div>
                      <p className={`text-xs font-semibold mt-1 ${o.eligible ? "text-green-700" : "text-gray-700"}`}>
                        {o.eligible
                          ? `You save ${rupees(o.discount)}`
                          : `Add ${rupees(o.amountNeeded)} more to unlock`}
                      </p>
                    </div>
                  </div>

                  {isApplied ? (
                    <span className="inline-flex items-center gap-1 flex-shrink-0 text-xs font-semibold uppercase tracking-widest text-green-700">
                      <Check size={14} aria-hidden="true" /> Applied
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => applyOffer(o)}
                      disabled={!o.eligible}
                      aria-label={`Apply ${o.code}`}
                      className="flex-shrink-0 text-xs font-semibold uppercase tracking-widest text-blue-800 hover:text-red-600 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors py-2"
                    >
                      Apply
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="mt-2 text-xs font-semibold text-blue-800 hover:underline"
            >
              {showAll ? "Show fewer" : `View all ${offers.length} offers`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
