import { ChevronDown } from "lucide-react";
import type { Faq } from "../lib/faqs";

// Accordion built on native <details>/<summary>: keyboard-accessible, works
// without JavaScript, and needs no state. Server-renderable.
export default function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="border-t border-gray-200">
      {items.map((f) => (
        <details key={f.q} className="group border-b border-gray-200">
          <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <span className="text-sm sm:text-base font-semibold text-gray-900 group-open:text-red-600 transition-colors">
              {f.q}
            </span>
            <ChevronDown size={18} className="flex-shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
          </summary>
          <p className="pb-5 pr-8 text-sm text-gray-600 leading-relaxed">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
