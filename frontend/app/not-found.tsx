import type { Metadata } from "next";
import Link from "next/link";
import Header from "../components/Header";
import Footer from "../components/Footer";

export const metadata: Metadata = { title: "Page not found" };

// Shown for any URL that doesn't exist, and whenever a page calls notFound()
// (e.g. an unknown product slug). The search box is a plain GET form, so it
// works even in a server component with no client JavaScript.
export default function NotFound() {
  return (
    <div className="min-h-screen bg-white flex flex-col" style={{ fontFamily: "'Inter', sans-serif" }}>
      <Header />
      <main className="flex-1 flex items-center justify-center px-5 py-20">
        <div className="w-full max-w-lg text-center">
          <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-3">Error 404</p>
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 heading-font uppercase mb-4">Page not found</h1>
          <p className="text-gray-500 text-sm leading-relaxed mb-8">
            The page you&apos;re looking for doesn&apos;t exist or may have moved. Try searching for what you need, or
            head back to the catalogue.
          </p>

          <form action="/products" method="get" className="flex mb-8">
            <input
              name="q"
              type="search"
              placeholder="Search products…"
              aria-label="Search products"
              className="flex-1 min-w-0 border border-gray-300 px-4 py-3 text-sm focus:outline-none focus:border-blue-800"
            />
            <button
              type="submit"
              className="bg-blue-800 hover:bg-blue-900 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-6"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/products"
              className="bg-red-600 hover:bg-red-700 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-7 py-3.5"
            >
              Browse Products
            </Link>
            <Link
              href="/"
              className="border border-gray-300 hover:border-gray-900 transition-colors text-gray-700 text-xs font-semibold tracking-widest uppercase px-7 py-3.5"
            >
              Back to Home
            </Link>
          </div>
          <p className="text-xs text-gray-400 mt-8">
            Looking for an order?{" "}
            <Link href="/track-order" className="text-blue-800 font-semibold hover:underline">
              Track it here
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
