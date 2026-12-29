// Structured data (JSON-LD) so Google can understand a page and, where it
// qualifies, show price / availability / star ratings in search results.
// Everything here is plain data — the pages embed it in a
// <script type="application/ld+json"> tag.

import type { Faq } from "./faqs";
import type { Product } from "./types";

// JSON placed inside a <script> tag must not be able to close it early. A
// product name or description containing "</script>" would otherwise break
// out of the tag, so "<" is escaped (JSON.parse reads it back identically).
export function safeJson(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function absolute(url: string | null, siteUrl: string): string | null {
  if (!url) return null;
  try {
    return new URL(url, siteUrl).toString();
  } catch {
    return null;
  }
}

// product: the shape returned by adaptProduct() in lib/api.ts
export function productJsonLd({
  product,
  categoryName,
  pageUrl,
  siteUrl,
}: {
  product: Product;
  categoryName?: string;
  pageUrl: string;
  siteUrl: string;
}) {
  const images = (product.images?.length ? product.images : product.image ? [product.image] : [])
    .map((src) => absolute(src, siteUrl))
    .filter(Boolean);

  // schema.org objects are open-ended, so this one is a plain dictionary.
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.desc,
    ...(images.length ? { image: images } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    ...(categoryName ? { category: categoryName } : {}),
    brand: { "@type": "Brand", name: "Taraknath Engineering Works" },
    manufacturer: { "@type": "Organization", name: "Taraknath Engineering Works" },
    url: pageUrl,
  };

  // Only items that can actually be bought online get an offer; quote-only
  // products are described but not priced.
  if (product.isBuyable && product.price != null && Number(product.price) > 0) {
    const inStock = typeof product.stock === "number" ? product.stock > 0 : true;
    data.offers = {
      "@type": "Offer",
      url: pageUrl,
      priceCurrency: "INR",
      price: Number(product.price).toFixed(2),
      itemCondition: "https://schema.org/NewCondition",
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: "Taraknath Engineering Works" },
    };
  }

  // Ratings only when there are real reviews behind them
  if (product.ratingCount > 0 && product.ratingAvg != null) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Number(product.ratingAvg).toFixed(1),
      reviewCount: product.ratingCount,
    };
  }

  return data;
}

export function breadcrumbJsonLd(crumbs: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.url,
    })),
  };
}

export function faqJsonLd(faqs: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
