"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";

// Floating "Chat on WhatsApp" button — a familiar trust signal for B2B
// buyers in India. Shows only when NEXT_PUBLIC_WHATSAPP_NUMBER is set
// (country code + number, digits only, e.g. 919876543210), so nothing
// appears on the site until you've given it a real number.
const NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(/\D/g, "");

export default function WhatsAppButton() {
  const pathname = usePathname() || "";
  const [pageUrl, setPageUrl] = useState("");

  // The current page's address goes into the pre-filled message so whoever
  // answers knows which product the customer was looking at.
  useEffect(() => {
    setPageUrl(window.location.href);
  }, [pathname]);

  if (!NUMBER) return null;
  // Not on admin screens, and not in the middle of paying
  if (pathname.startsWith("/admin") || pathname.startsWith("/checkout")) return null;

  const onProductPage = /^\/products\/[^/]+\/[^/]+/.test(pathname);
  const text = `Hello Taraknath Engineering Works, I have a query${pageUrl ? ` about ${pageUrl}` : ""}.`;

  return (
    <a
      href={`https://wa.me/${NUMBER}?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className={`fixed right-4 sm:right-6 z-50 w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5b] text-white shadow-lg flex items-center justify-center transition-colors ${
        onProductPage ? "bottom-24 md:bottom-6" : "bottom-6"
      }`}
    >
      <MessageCircle size={28} />
    </a>
  );
}
