import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What personal information Taraknath Engineering Works collects, why, and how it is protected.",
};

export default function PrivacyPolicyPage() {
  return (
    <PolicyPage
      title="Privacy Policy"
      updated="October 2026"
      intro="This policy explains what personal information we collect when you use this website, what we use it for, and the choices you have. We only collect what we need to run the store and serve our customers."
      sections={[
        {
          heading: "Information we collect",
          bullets: [
            "Account details: your name, email address and, if you use email sign-up, a password (stored only in scrambled/hashed form — we can never read it).",
            "Sign-in with Google: if you choose it, we receive your name, email address and profile photo from Google.",
            "Orders and delivery: shipping addresses, phone numbers, order history and the contents of your cart and wishlist.",
            "Enquiries: anything you submit through the contact form or a quote request.",
            "Reviews: ratings and comments you post on products.",
          ],
        },
        {
          heading: "Payments",
          paragraphs: [
            "Payments are handled by Razorpay. Your card, UPI or bank details are entered on Razorpay's secure checkout and are never seen or stored by us — we only receive confirmation that a payment succeeded.",
          ],
        },
        {
          heading: "How we use your information",
          bullets: [
            "To create and manage your account and process, ship and support your orders.",
            "To send transactional emails such as order confirmations, shipping updates and password-reset links.",
            "To reply to enquiries and quote requests.",
            "To keep the site secure and prevent fraud or abuse.",
          ],
          paragraphs: ["We don't sell your personal information and we don't send marketing emails without your consent."],
        },
        {
          heading: "Who we share it with",
          paragraphs: [
            "Only the service providers needed to run the store, and only for that purpose: Razorpay (payments), Resend (sending email), Google/Firebase (sign-in), our hosting and database providers, and courier or freight partners who deliver your order. We may also disclose information if the law requires it.",
          ],
        },
        {
          heading: "Cookies",
          paragraphs: [
            "We use a secure session cookie to keep you logged in. It's essential for the site to work while you're signed in, and we don't use it for advertising.",
          ],
        },
        {
          heading: "How long we keep it",
          paragraphs: [
            "We keep account and order information for as long as your account is active and as long as we need it for accounting, tax and legal obligations. You can ask us to delete your account at any time (see below).",
          ],
        },
        {
          heading: "Your choices",
          paragraphs: [
            "You can view and update your name and saved addresses from your account. You can also ask us to give you a copy of, correct, or delete the personal information we hold about you by contacting us below. We handle personal data in line with applicable Indian law, including the Digital Personal Data Protection Act, 2023.",
          ],
        },
        {
          heading: "Security",
          paragraphs: [
            "Passwords are hashed, connections to the site are encrypted, and access to our systems is restricted. No system is completely secure, so please use a strong, unique password and keep it private.",
          ],
        },
        {
          heading: "Changes to this policy",
          paragraphs: [
            "If we change this policy we'll update the date at the top of this page. Continuing to use the site after a change means you accept the updated policy.",
          ],
        },
      ]}
    />
  );
}