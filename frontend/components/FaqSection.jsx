import Link from "next/link";
import FaqList from "./FaqList";
import { FAQS } from "../lib/faqs";

// Home-page teaser: the first few questions plus a link to the full list.
export default function FaqSection({ count = 5 }) {
  return (
    <section className="bg-white py-20 sm:py-24" aria-labelledby="faq-heading">
      <div className="max-w-3xl mx-auto px-5 sm:px-8">
        <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-3">FAQ</p>
        <h2 id="faq-heading" className="text-2xl sm:text-3xl font-bold text-gray-900 heading-font uppercase mb-8">
          Frequently Asked Questions
        </h2>
        <FaqList items={FAQS.slice(0, count)} />
        <div className="mt-8">
          <Link href="/faq" className="text-xs font-semibold tracking-widest uppercase text-blue-800 hover:text-red-600 transition-colors">
            See all questions →
          </Link>
        </div>
      </div>
    </section>
  );
}
