"use client";

import { useEffect } from "react";
import Link from "next/link";

// Catches unexpected errors while rendering a page (e.g. the backend being
// down) and shows a friendly message with a retry button instead of a blank
// screen. `reset` re-attempts rendering the failed segment.
//
// Deliberately doesn't render the site Header: if the Header itself were the
// thing that crashed, this page would crash too.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-5" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className="w-full max-w-lg text-center">
        <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-3">Something went wrong</p>
        <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 heading-font uppercase mb-4">
          We hit a snag
        </h1>
        <p className="text-gray-500 text-sm leading-relaxed mb-8">
          This page couldn&apos;t load properly. It&apos;s usually temporary — please try again. If it keeps
          happening, contact us and we&apos;ll sort it out.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={reset}
            className="bg-red-600 hover:bg-red-700 transition-colors text-white text-xs font-semibold tracking-widest uppercase px-7 py-3.5"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="border border-gray-300 hover:border-gray-900 transition-colors text-gray-700 text-xs font-semibold tracking-widest uppercase px-7 py-3.5"
          >
            Back to Home
          </Link>
          <Link
            href="/contact"
            className="text-blue-800 text-xs font-semibold tracking-widest uppercase hover:underline px-3 py-3.5"
          >
            Contact Us
          </Link>
        </div>
      </div>
    </div>
  );
}
