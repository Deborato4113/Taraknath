import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms for using the Taraknath Engineering Works website and placing orders.",
};

export default function TermsPage() {
  return (
    <PolicyPage
      title="Terms & Conditions"
      updated="October 2026"
      intro="By using this website or placing an order, you agree to these terms. Please read them along with our Shipping, Returns & Refunds and Privacy policies."
      sections={[
        {
          heading: "About us",
          paragraphs: [
            "This website is operated by Taraknath Engineering Works, an ISO 9001:2015 certified manufacturer based at 135, Rafi Ahmed Kidwai Road, Kolkata – 700 055, India.",
          ],
        },
        {
          heading: "Your account",
          paragraphs: [
            "You're responsible for keeping your login details confidential and for activity under your account. Please give accurate information and tell us if you suspect unauthorised use.",
          ],
        },
        {
          heading: "Products and pricing",
          bullets: [
            "Prices are in Indian Rupees (INR) and shown inclusive of applicable taxes unless stated otherwise.",
            "Product descriptions, images and specifications are provided in good faith; industrial items may vary slightly from photographs.",
            "We may correct pricing or stock errors and may cancel an order affected by one, with a full refund of anything you've paid.",
            "Some products are quote-only and aren't available to buy directly on the site.",
          ],
        },
        {
          heading: "Orders and payment",
          paragraphs: [
            "Placing an order is an offer to buy. It's accepted when your payment is confirmed and we send an order confirmation. Payments are processed securely by Razorpay. Discount codes are subject to their stated conditions (minimum order value, expiry, usage limits) and may be withdrawn at any time.",
          ],
        },
        {
          heading: "Quotes (RFQ)",
          paragraphs: [
            "A request for a quote is not an order. A quote is valid only for the period stated in it, and a contract is formed only when both parties have confirmed the quoted terms.",
          ],
        },
        {
          heading: "Shipping, returns and refunds",
          paragraphs: [
            "Delivery, return, refund and cancellation terms are set out in our Shipping Policy and Returns & Refunds policy, which form part of these terms.",
          ],
        },
        {
          heading: "Reviews and user content",
          paragraphs: [
            "Reviews should be honest and based on your own experience. We may remove content that is abusive, unlawful, misleading or off-topic. By posting a review you allow us to display it on the site.",
          ],
        },
        {
          heading: "Intellectual property",
          paragraphs: [
            "The content of this website — including text, photographs, drawings, logos and designs — belongs to Taraknath Engineering Works or its licensors and may not be copied or reused without our written permission.",
          ],
        },
        {
          heading: "Limitation of liability",
          paragraphs: [
            "To the fullest extent permitted by law, we aren't liable for indirect or consequential losses arising from use of the website or products. Our total liability for any order is limited to the amount you paid for it. Nothing here limits liability that cannot be limited by law, or your statutory consumer rights.",
          ],
        },
        {
          heading: "Governing law",
          paragraphs: [
            "These terms are governed by the laws of India. Any dispute is subject to the jurisdiction of the courts at Kolkata, West Bengal.",
          ],
        },
        {
          heading: "Changes",
          paragraphs: [
            "We may update these terms from time to time; the date at the top shows the latest version. Orders are governed by the terms in force when they were placed.",
          ],
        },
      ]}
    />
  );
}
