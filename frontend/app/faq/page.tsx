import type { Metadata } from "next";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import FaqList from "../../components/FaqList";
import { FAQS } from "../../lib/faqs";
import { faqJsonLd, safeJson } from "../../lib/jsonLd";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about ordering, delivery, returns, GST invoices and payments at Taraknath Engineering Works.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <div className="min-h-screen bg-white flex flex-col" style={{ fontFamily: "'Inter', sans-serif" }}>
      <Header />

      <div className="bg-gray-50 border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
          <p className="mono text-[11px] font-semibold tracking-[0.3em] text-red-600 uppercase mb-2">Help</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 heading-font uppercase">
            Frequently Asked Questions
          </h1>
        </div>
      </div>
      <div className="h-1 w-full bg-blue-800" />

      <div className="flex-1 max-w-3xl mx-auto w-full px-5 sm:px-8 py-10 sm:py-14">
        <FaqList items={FAQS} />
        <p className="text-sm text-gray-500 mt-10">
          Can't find your answer? <a href="/contact" className="text-blue-800 font-semibold hover:underline">Contact us</a> and we'll help.
        </p>
      </div>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(faqJsonLd(FAQS)) }} />
      <Footer />
    </div>
  );
}
