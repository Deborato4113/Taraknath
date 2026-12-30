import type { Metadata } from "next";
import ProductDetailPage from "../../../../components/ProductDetailPage";
import { BEARING_SERVICES } from "../../../../lib/data";
import { getCategory, getProductBySlug } from "../../../../lib/api";
import { notFound } from "next/navigation";
import { productJsonLd, breadcrumbJsonLd, safeJson } from "../../../../lib/jsonLd";
import type { CategorySlug } from "../../../../lib/types";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

const CATEGORY_NAMES: Record<CategorySlug, string> = {
  shipyard: "Shipyard Products",
  deck: "Deck Machinery",
  bronze: "Bronze Items",
  bearing: "White Metal Lining Bearing and Thrust Pads",
  babbit: "Babbit Lining Bearing and Thrust Pads",
  fabrication: "Fabrication and Machining",
};

// NOTE: [productId] is a historical name for this route segment — it's
// actually a product *slug* now (e.g. "lockers", "anchor-capstan"), not a
// numeric index. Renaming the folder to [productSlug] would be cleaner but
// isn't required — Next.js just passes whatever the folder is named as the
// param key, so we keep reading params.productId here to avoid a rename.

interface PageProps {
  params: Promise<{ category: string; productId: string }>;
}

// Checks that the category in the web address is one we have.
function isCategory(slug: string): slug is CategorySlug {
  return Object.keys(CATEGORY_NAMES).includes(slug);
}

export async function generateStaticParams() {
  // Docker build (NEXT_OUTPUT=standalone): the API isn't reachable while the
  // image is being built, so skip prerendering — pages are generated on the
  // first request instead and cached (revalidate: 60). Elsewhere: unchanged.
  if (process.env.NEXT_OUTPUT === "standalone") return [];
  // Only pre-building the DB-backed categories here; the "bearing" category
  // is a services page, not individual product detail pages.
  const categories = Object.keys(CATEGORY_NAMES).filter((c) => c !== "bearing");
  const params: { category: string; productId: string }[] = [];
  for (const category of categories) {
    const data = await getCategory(category);
    if (!data) continue;
    for (const item of data.items) {
      params.push({ category, productId: item.slug });
    }
  }
  return params;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category, productId } = await params;
  if (category === "bearing") return {};
  const product = await getProductBySlug(productId);
  if (!product) return {};

  const title = product.name;
  const description = product.desc;
  const url = `/products/${category}/${productId}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      images: product.images?.length ? product.images : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: product.images?.length ? product.images : undefined,
    },
  };
}

export default async function Page({ params }: PageProps) {
  const { category, productId: slug } = await params;
  if (!isCategory(category) || category === "bearing") notFound();

  const [product, categoryData] = await Promise.all([
    getProductBySlug(slug),
    getCategory(category),
  ]);

  if (!product || !categoryData) notFound();

  // Compute prev/next within this category's product list for the
  // Previous/Next navigation buttons at the bottom of the page.
  const items = categoryData.items;
  const currentIndex = items.findIndex((p) => p.slug === slug);
  const prevSlug = currentIndex > 0 ? items[currentIndex - 1].slug : null;
  const nextSlug = currentIndex < items.length - 1 ? items[currentIndex + 1].slug : null;

  // "You may also like" — other buyable products in the same category,
  // excluding the one being viewed. We already have the whole category's
  // product list in hand (used for prev/next above), so no extra fetch.
  const relatedItems = items.filter((p) => p.slug !== slug && p.isBuyable).slice(0, 4);

  // Structured data for search engines (price, availability, star rating)
  const pageUrl = `${SITE_URL}/products/${category}/${slug}`;
  const structuredData = [
    productJsonLd({ product, categoryName: CATEGORY_NAMES[category], pageUrl, siteUrl: SITE_URL }),
    breadcrumbJsonLd([
      { name: "Home", url: `${SITE_URL}/` },
      { name: CATEGORY_NAMES[category], url: `${SITE_URL}/products/${category}` },
      { name: product.name, url: pageUrl },
    ]),
  ];

  return (
    <>
      {structuredData.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(d) }} />
      ))}
      <ProductDetailPage
        item={product}
        category={category}
        categoryName={CATEGORY_NAMES[category]}
        prevSlug={prevSlug}
        nextSlug={nextSlug}
        relatedItems={relatedItems}
      />
    </>
  );
}
