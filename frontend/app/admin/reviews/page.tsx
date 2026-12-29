"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Star, Trash2 } from "lucide-react";
import type { AdminReview, ApiError, ApiResponse } from "../../../lib/types";

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReview[] | null>(null);
  const [error, setError] = useState("");
  const [rating, setRating] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setReviews(null);
    setError("");
    fetch(`/api/admin/reviews${rating ? `?rating=${rating}` : ""}`)
      .then((res) => res.json().then((data: ApiResponse<AdminReview[]>) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) return setError(data.error || "Failed to load reviews");
        setReviews(data);
      })
      .catch(() => setError("Failed to load reviews"));
  }, [rating]);

  async function handleDelete(review: AdminReview) {
    const who = review.user?.name || review.user?.email || "this customer";
    if (!window.confirm(`Delete ${who}'s ${review.rating}★ review of "${review.product?.name}"? This can't be undone.`)) return;

    setDeletingId(review.id);
    const res = await fetch(`/api/admin/reviews/${review.id}`, { method: "DELETE" });
    const data: ApiError = await res.json().catch(() => ({}));
    setDeletingId(null);

    if (!res.ok) {
      alert(data.error || "Failed to delete review");
      return;
    }
    setReviews((prev) => prev && prev.filter((r) => r.id !== review.id));
  }

  return (
    <div>
      <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">Moderation</p>
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-6">Reviews</h1>

      <div className="flex flex-wrap items-center gap-2 mb-6">
        {[["", "All"], ["1", "1★"], ["2", "2★"], ["3", "3★"], ["4", "4★"], ["5", "5★"]].map(([value, label]) => (
          <button
            key={value}
            onClick={() => setRating(value)}
            className={`px-3 py-1.5 text-xs font-semibold border transition-colors ${
              rating === value
                ? "bg-gray-900 text-white border-gray-900"
                : "bg-white text-gray-600 border-gray-300 hover:border-blue-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!reviews && !error ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : reviews && reviews.length === 0 ? (
        <p className="text-sm text-gray-500">No reviews{rating ? ` with ${rating} stars` : ""} yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {(reviews || []).map((r) => (
            <div key={r.id} className="bg-white border border-gray-200 px-4 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-amber-500 mb-1" aria-label={`${r.rating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={14} fill={n <= r.rating ? "currentColor" : "none"} className={n <= r.rating ? "" : "text-gray-300"} />
                    ))}
                    {r.isVerifiedPurchase && (
                      <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-green-700 bg-green-100 px-1.5 py-0.5">
                        Verified purchase
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap break-words">
                    {r.comment || <span className="text-gray-400">No written comment</span>}
                  </p>
                  <p className="text-xs text-gray-500 mt-2">
                    {r.user?.name || "Anonymous"} · {r.user?.email} · {new Date(r.createdAt).toLocaleDateString("en-IN")} ·{" "}
                    {r.product ? (
                      <Link
                        href={`/products/${r.product.category?.slug}/${r.product.slug}`}
                        className="text-blue-800 hover:underline"
                        target="_blank"
                      >
                        {r.product.name}
                      </Link>
                    ) : (
                      "Deleted product"
                    )}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(r)}
                  disabled={deletingId === r.id}
                  className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-red-600 disabled:opacity-50 whitespace-nowrap"
                >
                  <Trash2 size={14} />
                  {deletingId === r.id ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
