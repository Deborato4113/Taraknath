import type { Metadata } from "next";
import CategoryPageClient from "../../../components/CategoryPageClient";
import type { CategoryMeta } from "../../../components/CategoryPageClient";
import { BEARING_SERVICES } from "../../../lib/data";
import { getCategory } from "../../../lib/api";
import { notFound } from "next/navigation";
import type { CategorySlug } from "../../../lib/types";

// The "bearing" category is a set of services (Manufacturing/Repair/Service),
// not individually-photographed products — it stays as static content rather
// than DB-backed products. Every other category now comes from the database.
const CATEGORY_NAMES: Record<CategorySlug, string> = {
  shipyard: "Shipyard Products",
  deck: "Deck Machinery",
  bronze: "Bronze Items",
  bearing: "White Metal Lining Bearing and Thrust Pads",
  babbit: "Babbit Lining Bearing and Thrust Pads",
  fabrication: "Fabrication and Machining",
};

interface PageProps {
  params: Promise<{ category: string }>;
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
  return Object.keys(CATEGORY_NAMES).map((key) => ({ category: key }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params;
  if (!isCategory(category)) return {};
  const name = CATEGORY_NAMES[category];

  const title = name;
  const description = `Browse all ${name} manufactured by Taraknath Engineering Works, ISO 9001:2015 certified.`;
  const url = `/products/${category}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function CategoryPage({ params }: PageProps) {
  const { category } = await params;
  if (!isCategory(category)) notFound();

  if (category === "bearing") {
    const meta: CategoryMeta = {
      name: CATEGORY_NAMES.bearing,
      tag: "ASNT Level 2 Verified",
      items: BEARING_SERVICES,
      kind: "bearing",
    };
    return <CategoryPageClient category={category} meta={meta} />;
  }

  const data = await getCategory(category);
  if (!data) notFound();

  const meta: CategoryMeta = {
    name: data.name,
    tag: data.tag,
    items: data.items,
    kind: "items",
  };

  return <CategoryPageClient category={category} meta={meta} />;
}
