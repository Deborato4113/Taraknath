import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";

export const metadata: Metadata = {
  title: "Shipping Policy",
  description: "How Taraknath Engineering Works processes, ships and delivers orders across India.",
};

// ─── Review these with the business before going live ───────────────────
// The numbers below are sensible defaults, not commitments you've agreed to.
const DISPATCH_DAYS = "1–2 business days";
const REPORT_DAMAGE_WITHIN = "48 hours";
// Keep these in line with the ranges in components/PincodeDeliveryEstimate.tsx
// ────────────────────────────────────────────────────────────────────────

export default function ShippingPolicyPage() {
  return (
    <PolicyPage
      title="Shipping Policy"
      updated="October 2026"
      intro="We manufacture industrial and marine components in Kolkata and ship them across India. This page explains how orders placed on this website are processed and delivered."
      sections={[
        {
          heading: "Where we ship",
          paragraphs: [
            "We currently deliver within India only. Enter your pincode on any product page to see an estimated delivery window for your location.",
          ],
        },
        {
          heading: "Order processing",
          bullets: [
            `In-stock catalogue items are normally dispatched within ${DISPATCH_DAYS} of payment being confirmed.`,
            "Made-to-order, fabricated and custom items are produced against your order or quote, so their lead time is confirmed with you directly and may be longer.",
            "Orders are processed on business days; orders placed on weekends or public holidays are processed the next business day.",
          ],
        },
        {
          heading: "Delivery timelines",
          paragraphs: [
            "Estimated delivery time depends on how far your pincode is from our Kolkata facility. These are estimates, not guarantees, and exclude the processing time above.",
          ],
          bullets: [
            "Eastern region (West Bengal, Odisha, North-East and nearby): about 2–4 days",
            "Neighbouring regions: about 3–6 days",
            "Rest of India: about 5–9 days",
            "Major metros are usually about a day faster",
          ],
        },
        {
          heading: "Shipping charges",
          paragraphs: [
            "Any applicable shipping or freight charges are confirmed on your order or quote before you pay. Heavy and oversized items (for example deck machinery and fabricated assemblies) may be sent by freight carrier, which can change the cost and timeline.",
          ],
        },
        {
          heading: "Tracking your order",
          paragraphs: [
            "You'll get an email when your order is confirmed and again when its status changes (processing, shipped, delivered). You can also check progress any time under My Orders, or use the Track Order page with your order ID and the email or phone number on the order — no login needed.",
          ],
        },
        {
          heading: "Damaged or incorrect deliveries",
          paragraphs: [
            `Please inspect your package on delivery. If something arrives damaged or isn't what you ordered, contact us within ${REPORT_DAMAGE_WITHIN} with your order ID and photos of the item and packaging, and we'll arrange a replacement or refund as described in our Returns & Refunds policy.`,
          ],
        },
        {
          heading: "Delays",
          paragraphs: [
            "Weather, carrier disruptions, strikes or incorrect address details can delay a delivery. We'll keep you updated if we learn of a significant delay. Please make sure your address and phone number are correct so the carrier can reach you.",
          ],
        },
      ]}
    />
  );
}