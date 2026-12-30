// The shapes of the data this app works with, in one place.
//
// Types starting with "Api" describe what the backend sends, exactly as it
// arrives. The rest are the shapes the pages and components use. If a
// backend route changes what it returns, update the type here and the
// compiler will point at every place that needs to change.

// Money columns are Decimal in the database, and Decimal is sent as a
// string ("1234.50") so no paise are lost. Use Number(value) for maths.
export type Money = string;

// Dates arrive as ISO strings ("2026-09-06T23:37:09.061Z").
export type IsoDate = string;

export type UserRole = "CUSTOMER" | "ADMIN";

export type OrderStatus =
  | "PENDING"
  | "PAID"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export type QuoteStatus = "NEW" | "CONTACTED" | "CLOSED";

export type CouponType = "PERCENT" | "FLAT";

// What the backend sends when something goes wrong.
export interface ApiError {
  error?: string;
}

// A response from our own /api routes: the data itself, or (when the
// request failed) an object with an `error` message instead.
export type ApiResponse<T> = T & ApiError;

// ── Catalogue ────────────────────────────────────────────────────────────

export type CategorySlug =
  | "shipyard"
  | "deck"
  | "bronze"
  | "bearing"
  | "babbit"
  | "fabrication";

export interface ApiCategory {
  id: string;
  slug: string;
  name: string;
  code: string | null;
  blurb: string | null;
  tag: string | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface ApiProductImage {
  id: string;
  url: string;
  position: number;
  productId: string;
}

export interface ApiProduct {
  id: string;
  sku: string;
  name: string;
  slug: string;
  tag: string | null;
  description: string;
  price: Money | null; // null = "Request a Quote" only
  mrp: Money | null;
  isBuyable: boolean;
  stock: number;
  isPublished: boolean;
  categoryId: string;
  images: ApiProductImage[];
  category?: ApiCategory; // only when the route includes it
  ratingAvg?: number | null; // added by the public product routes
  ratingCount?: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface ApiCategoryWithProducts extends ApiCategory {
  products: ApiProduct[];
}

// GET /api/products?page=…
export interface ApiProductPage {
  items: ApiProduct[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// A product as the components use it — made by adaptProduct() in lib/api.ts.
export interface Product {
  id: string;
  slug: string;
  sku: string | null;
  name: string;
  tag: string | null;
  desc: string;
  image: string | null;
  images: string[];
  price: Money | null;
  mrp: Money | null;
  isBuyable: boolean;
  stock: number | null;
  ratingAvg: number | null;
  ratingCount: number;
  categorySlug: string | null;
}

// The "bearing" category is a list of services, not products.
export interface ServiceItem {
  name: string;
  desc: string;
}

export interface CategoryData {
  slug: string;
  name: string;
  tag: string | null;
  blurb: string | null;
  items: Product[];
}

// What "Recently viewed" keeps in the browser.
export interface RecentItem {
  slug: string;
  category: string;
  name: string;
  image: string | null;
  price: Money | null;
  mrp: Money | null;
}

// ── Cart and wishlist ────────────────────────────────────────────────────

export interface CartProduct {
  id: string;
  name: string;
  slug: string;
  price: Money | null;
  stock: number;
  image: string | null;
  categorySlug: string | null;
}

export interface CartLine {
  id: string;
  quantity: number;
  product: CartProduct;
}

export interface Cart {
  items: CartLine[];
  subtotal: number;
}

export interface WishlistEntry {
  id: string;
  productId: string;
  product: ApiProduct;
  createdAt: IsoDate;
}

// GET /api/account
export interface AccountUser {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
}

// ── Orders ───────────────────────────────────────────────────────────────

export interface Address {
  id: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  phone: string;
}

export interface OrderItem {
  id: string;
  quantity: number;
  price: Money; // price at the time of purchase
  product: { name: string; slug: string };
}

interface OrderBase {
  id: string;
  status: OrderStatus;
  subtotal: Money;
  discount: Money;
  total: Money;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

// One row in "My Orders".
export interface Order extends OrderBase {
  gstin: string | null;
  billingName: string | null;
  items: OrderItem[];
}

// The order confirmation page.
export interface OrderDetail extends OrderBase {
  gstin: string | null;
  billingName: string | null;
  address: Address | null;
  coupon: Coupon | null;
  items: (Omit<OrderItem, "product"> & { product: ApiProduct })[];
}

// Guest order tracking — deliberately has no user or street address.
export interface TrackedOrder extends OrderBase {
  coupon: { code: string } | null;
  items: OrderItem[];
  shippingCity: string | null;
  shippingState: string | null;
}

// What checkout needs to open the Razorpay popup.
export interface CreatedOrder {
  orderId: string;
  razorpayOrderId: string;
  amount: number; // in paise
  currency: string;
  keyId: string;
}

// ── Coupons ──────────────────────────────────────────────────────────────

export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: Money;
  minOrderValue: Money | null;
  maxDiscount: Money | null;
  usageLimit: number | null; // null = unlimited
  timesUsed: number;
  expiresAt: IsoDate | null;
  isActive: boolean;
}

// A coupon that has been checked against the current cart.
export interface AppliedCoupon {
  valid: true;
  code: string;
  type: CouponType;
  value: number;
  discount: number;
  message: string;
}

// One row in the offer list at checkout (GET /api/coupons/available),
// worked out for the current cart total.
export interface CouponOffer {
  code: string;
  type: CouponType;
  value: number;
  minOrderValue: number | null;
  maxDiscount: number | null;
  expiresAt: IsoDate | null;
  eligible: boolean; // false = the cart hasn't reached minOrderValue yet
  discount: number; // what it takes off this cart; 0 while locked
  amountNeeded: number; // how much more to spend to unlock it; 0 when eligible
  message: string;
}

// ── Reviews ──────────────────────────────────────────────────────────────

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  isVerifiedPurchase: boolean;
  createdAt: IsoDate;
  userId: string;
  userName: string;
}

export interface ReviewSummary {
  reviews: Review[];
  average: number;
  count: number;
}

export interface FeaturedReview {
  id: string;
  rating: number;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: IsoDate;
  firstName: string;
  product: { name: string; slug: string; categorySlug?: string };
}

// ── Admin ────────────────────────────────────────────────────────────────

export interface AdminOrder extends OrderBase {
  gstin: string | null;
  billingName: string | null;
  user: { name: string | null; email: string };
  address: Address | null;
  payment: { status: "CREATED" | "SUCCESS" | "FAILED"; razorpayPaymentId: string | null } | null;
  items: (Omit<OrderItem, "product"> & { product: { name: string; sku: string } })[];
}

export interface AdminQuoteRequest {
  id: string;
  status: QuoteStatus;
  projectRef: string | null;
  message: string | null;
  createdAt: IsoDate;
  user: { name: string | null; email: string; phone: string | null };
  items: {
    id: string;
    quantity: number;
    note: string | null;
    product: { name: string; sku: string };
  }[];
}

export interface AdminReview {
  id: string;
  rating: number;
  comment: string | null;
  isVerifiedPurchase: boolean;
  createdAt: IsoDate;
  user: { name: string | null; email: string } | null;
  product: { id: string; name: string; slug: string; category: { slug: string } | null } | null;
}

export interface NewsletterSubscribers {
  count: number;
  subscribers: { id: string; email: string; createdAt: IsoDate }[];
}

export interface SalesDay {
  date: string; // "2026-12-01"
  revenue: number;
  orders: number;
}

export interface AdminStats {
  productCount: number;
  orderCount: number;
  pendingOrders: number;
  revenue: number;
  salesByDay: SalesDay[];
  salesWindowDays: number;
  topProducts: { id: string; name: string; slug: string; sku: string; units: number; revenue: number }[];
  lowStock: { id: string; name: string; sku: string; stock: number }[];
  lowStockThreshold: number;
}
