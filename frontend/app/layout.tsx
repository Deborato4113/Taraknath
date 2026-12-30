import "./globals.css";
import { preload } from "react-dom";
import type { Metadata } from "next";
import { Suspense } from "react";
import type { ReactNode } from "react";
import BackendWaker from "../components/BackendWaker";
import AuthProvider from "../components/AuthProvider";
import { CartProvider } from "../components/CartContext";
import { ToastProvider } from "../components/ToastContext";
import MiniCart from "../components/MiniCart";
import { CompareProvider } from "../components/CompareContext";
import CompareBar from "../components/CompareBar";
import WhatsAppButton from "../components/WhatsAppButton";
import NavigationProgress from "../components/NavigationProgress";

// Falls back to localhost in dev; set NEXT_PUBLIC_SITE_URL to your real
// production domain (e.g. https://www.taraknathengineeringworks.com) once
// deployed — this is what lets Next.js turn relative image paths (like
// /Photos/...) into full absolute URLs for Open Graph / Twitter previews
// and for the sitemap below.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Taraknath Engineering Works",
    template: "%s — Taraknath Engineering Works",
  },
  description:
    "ISO 9001:2015 certified manufacturer of shipyard products, deck machinery, bronze items and white metal lining journal bearings. Supplying GRSE and major industrial customers across India.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/favicon.ico"],
  },
  openGraph: {
    siteName: "Taraknath Engineering Works",
    type: "website",
    locale: "en_IN",
    images: ["/TEW-works.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/TEW-works.jpg"],
  },
};

// The fonts used at the top of every page, fetched early so text doesn't
// change shape (and move the layout) after it first appears.
const PRELOAD_FONTS = [
  "/fonts/inter-latin.woff2",
  "/fonts/oswald-latin.woff2",
  "/fonts/jetbrains-mono-latin.woff2",
];

export default function RootLayout({ children }: { children: ReactNode }) {
  PRELOAD_FONTS.forEach((href) =>
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" })
  );

  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <BackendWaker />
        <AuthProvider>
          <ToastProvider>
            <CartProvider>
              <CompareProvider>
                {children}
                <MiniCart />
                <CompareBar />
                <WhatsAppButton />
              </CompareProvider>
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}