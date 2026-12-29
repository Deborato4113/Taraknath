"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StarRating from "./StarRating";
import type { FeaturedReview } from "../lib/types";

// Real reviews only. This pulls the best written reviews customers have
// actually left on products (4–5 stars, verified purchases first) — nothing
// is made up. If there aren't any yet, the whole section stays hidden
// rather than showing an empty or invented one.
export default function Testimonials() {
  const [reviews, setReviews] = useState<FeaturedReview[]>([]);

  useEffect(() => {
    fetch("/api/reviews/featured")
      .then((res) => res.json())
      .then((data) => Array.isArray(data) && setReviews(data))
      .catch(() => {});
  }, []);

  if (reviews.length === 0) return null;

  return (
    <section className="bg-gray-50 py-20 sm:py-24" aria-labelledby="testimonials-heading">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-3">Customer Reviews</p>
        <h2 id="testimonials-heading" className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-10">
          What Our Customers Say
        </h2>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {reviews.map((r) => (
            <figure key={r.id} className="bg-white border border-gray-200 p-6 flex flex-col">
              <StarRating value={r.rating} size={15} />
              <blockquote className="text-sm text-gray-600 leading-relaxed mt-3 mb-5 line-clamp-5">
                “{r.comment}”
              </blockquote>
              <figcaption className="mt-auto text-xs">
                <span className="font-semibold text-gray-900">{r.firstName}</span>
                {r.isVerifiedPurchase && (
                  <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-green-700 bg-green-100 px-1.5 py-0.5">
                    Verified purchase
                  </span>
                )}
                {r.product?.categorySlug && (
                  <Link
                    href={`/products/${r.product.categorySlug}/${r.product.slug}`}
                    className="block text-gray-500 hover:text-red-600 mt-1 truncate"
                  >
                    on {r.product.name}
                  </Link>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
