// Razorpay's checkout script (loaded with <Script> on /checkout) adds
// window.Razorpay. Only the parts we use are described here.
interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number; // in paise
  currency: string;
  name: string;
  description?: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color?: string };
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>;
  modal?: { ondismiss?: () => void };
}

interface Window {
  Razorpay: new (options: RazorpayOptions) => { open: () => void };
}
