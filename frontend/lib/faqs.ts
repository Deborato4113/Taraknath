// Frequently asked questions — shown on the home page (first few) and on
// /faq (all), and fed into FAQPage structured data. Plain text answers only
// (no markup) so the same strings work in the page and in the JSON-LD.
//
// These mirror the numbers in the Shipping / Returns policy pages
// (dispatch within 1–2 business days, 7-day returns, refunds in 5–7
// business days). If you change a policy, change the matching answer here.

export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: "Are your products ISO certified?",
    a: "Yes. Taraknath Engineering Works is an ISO 9001:2015 certified manufacturer based in Kolkata, supplying shipyard products, deck machinery components, bronze castings and white metal lining bearings.",
  },
  {
    q: "How do I buy something that isn't priced on the website?",
    a: "Use “Request Bulk Quote” on the product page, or the Quote Request page, and tell us the quantity and any specification. Our team will get back to you directly with pricing and lead time.",
  },
  {
    q: "How long will my order take to arrive?",
    a: "In-stock catalogue items are normally dispatched within 1–2 business days of payment. Delivery then takes roughly 2–4 days in eastern India and 5–9 days for the rest of India. Enter your pincode on any product page for an estimate. Made-to-order and fabricated items have their lead time confirmed with you directly.",
  },
  {
    q: "How can I track my order?",
    a: "Logged-in customers can see every order under My Orders. You can also use the Track Order page with your order ID and the email or phone number on the order — no login needed.",
  },
  {
    q: "Can I get a GST invoice for my business?",
    a: "Yes. At checkout, tick “I need a GST invoice” and enter your business name and GSTIN. Once your order is paid, you can download the invoice as a PDF from My Orders.",
  },
  {
    q: "Can I cancel an order?",
    a: "You can cancel from My Orders any time before the order ships. A paid order is refunded to your original payment method. Once an order has shipped it can't be cancelled, but it can be returned under our Returns & Refunds policy.",
  },
  {
    q: "What is your return policy?",
    a: "Standard items can be returned within 7 days of delivery if they are defective, damaged, not what you ordered, or unused in original packaging. Custom and made-to-order items are not returnable unless defective or not to the agreed specification.",
  },
  {
    q: "How long do refunds take?",
    a: "Approved refunds go back to your original payment method. Allow 5–7 business days after approval for it to show in your account; timing after that depends on your bank or card issuer.",
  },
  {
    q: "What payment methods do you accept?",
    a: "Payments are handled securely by Razorpay. The available methods, such as cards, UPI and net banking, are shown at checkout. We never see or store your card or bank details.",
  },
  {
    q: "I forgot my password. What do I do?",
    a: "Choose “Forgot password?” on the login page and enter your email. We'll send you a link, valid for one hour, to set a new password.",
  },
];
