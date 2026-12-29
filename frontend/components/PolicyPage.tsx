import Link from "next/link";
import Header from "./Header";
import Footer from "./Footer";
import type { ReactNode } from "react";

export interface PolicySection {
  heading: string;
  paragraphs?: ReactNode[];
  bullets?: ReactNode[];
}

// Shared layout for the legal/policy pages (shipping, returns, privacy,
// terms) so they all look the same and each page file is just its text.
//
// `sections` is an array of { heading, paragraphs?: string[], bullets?: string[] }.
// The contact block at the bottom is added automatically.
export default function PolicyPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro?: ReactNode;
  sections: PolicySection[];
}) {
  return (
    <div className="min-h-screen bg-white flex flex-col" style={{ fontFamily: "'Inter', sans-serif" }}>
      <Header />

      <div className="bg-gray-50 border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
          <p className="text-xs text-gray-400 mono mb-3">
            <Link href="/" className="hover:text-red-600">Home</Link>
            <span className="mx-2">/</span>
            <span className="text-gray-700">{title}</span>
          </p>
          <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">Policies</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 heading-font uppercase">{title}</h1>
          <p className="text-xs text-gray-400 mono mt-3">Last updated: {updated}</p>
        </div>
      </div>
      <div className="h-1 w-full bg-blue-800" />

      <main className="flex-1 max-w-3xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {intro && <p className="text-gray-600 text-sm sm:text-base leading-relaxed mb-10">{intro}</p>}

        <div className="space-y-10">
          {sections.map((section, i) => (
            <section key={section.heading}>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 heading-font uppercase mb-3">
                <span className="text-red-600 mono text-sm mr-2">{String(i + 1).padStart(2, "0")}</span>
                {section.heading}
              </h2>
              {section.paragraphs?.map((p, j) => (
                <p key={j} className="text-gray-600 text-sm leading-relaxed mb-3">{p}</p>
              ))}
              {section.bullets && (
                <ul className="list-disc pl-5 space-y-1.5 text-gray-600 text-sm leading-relaxed">
                  {section.bullets.map((b, j) => (
                    <li key={j}>{b}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div className="mt-14 pt-8 border-t border-gray-200 text-sm text-gray-600 leading-relaxed">
          <p className="font-bold text-gray-900 heading-font uppercase mb-2">Questions?</p>
          <p>
            Taraknath Engineering Works, 135, Rafi Ahmed Kidwai Road, Kolkata – 700 055
            <br />
            Phone: 9331970742 ·{" "}
            <a href="mailto:taraknathengwks@yahoo.co.in" className="text-blue-800 hover:underline">
              taraknathengwks@yahoo.co.in
            </a>
          </p>
          <p className="mt-3 text-xs">
            Or use our{" "}
            <Link href="/contact" className="text-blue-800 font-semibold hover:underline">contact form</Link>.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
