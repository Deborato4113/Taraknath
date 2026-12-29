import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";

export const metadata: Metadata = {
  title: "Returns & Refunds",
  description: "Return, refund and cancellation terms for orders placed with Taraknath Engineering Works.",
};

// ─── Review these with the business before going live ───────────────────
const RETURN_WINDOW_DAYS = 7;
const REFUND_PROCESSING_DAYS = "5–7 business days";
// ────────────────────────────────────────────────────────────────────────

export default function ReturnsPolicyPage() {
  return (
    <PolicyPage
      title="Returns & Refunds"
      updated="October 2026"
      intro="We want you to be happy with what you receive. Because many of our products are precision-made industrial parts, the rules differ between standard catalogue items and custom work — both are explained below."
      sections={[
        {
          heading: "Returns on standard items",
          paragraphs: [
            `You can request a return within ${RETURN_WINDOW_DAYS} days of delivery if the item is:`,
          ],
          bullets: [
            "defective or damaged on arrival,",
            "not what you ordered, or",
            "unused, in its original condition and packaging.",
          ],
        },
        {
          heading: "Items we can't take back",
          bullets: [
            "Custom, made-to-order and fabricated items produced to your drawings or specification — unless they are defective or don't match the agreed specification.",
            "Items that have been installed, modified, machined or used.",
            "Items from a quotation (RFQ) order — these follow the terms agreed in your quote.",
          ],
        },
        {
          heading: "How to request a return",
          bullets: [
            "Contact us by phone or email with your order ID and the reason for the return, including photos if the item is damaged or incorrect.",
            "We'll confirm whether it's eligible and tell you how to send it back.",
            "Once we receive and inspect the item, we'll approve the refund or arrange a replacement.",
          ],
        },
        {
          heading: "Refunds",
          paragraphs: [
            `Approved refunds go back to your original payment method. Allow ${REFUND_PROCESSING_DAYS} after approval for it to show in your account; timing after that depends on your bank or card issuer.`,
            "If you used a discount code, the refund is for the amount you actually paid after the discount.",
          ],
        },
        {
          heading: "Cancelling an order",
          paragraphs: [
            "You can cancel an order before it ships by contacting us as soon as possible with your order ID — paid orders cancelled in time are refunded in full. Once an order has shipped, it can't be cancelled, but you can return it under the rules above. Custom orders already in production may not be cancellable.",
          ],
        },
        {
          heading: "Return shipping",
          paragraphs: [
            "If the return is due to our error (defective, damaged or wrong item), we'll cover the return shipping. For other eligible returns, return shipping is the customer's responsibility.",
          ],
        },
      ]}
    />
  );
}