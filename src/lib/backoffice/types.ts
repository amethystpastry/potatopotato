// Shapes shared by the back office server code and the /store screens. Types only: safe to import anywhere.
import type { Variant } from "@/lib/products";

export type OrderStatus = "new" | "preparing" | "out_for_delivery" | "delivered" | "cancelled";
export type Fulfilment = "delivery" | "collection";

export interface OrderLine {
  slug: string;
  variant: string;
  name: string;
  label: string;
  message?: string;
  price: number; // cents, each
  qty: number;
}

/** One line in an order's log: an email that went out, or a note that staff typed the order in. */
export interface MailLog {
  kind: string;
  to?: string;
  sent?: boolean;
  id?: string;
  error?: string;
  by?: string;
  at: string;
}

export interface Order {
  id: string;
  order_no: number;
  created_at: string;
  status: OrderStatus;
  source: "shop" | "manual";
  name: string;
  phone: string;
  email: string;
  fulfilment: Fulfilment;
  outlet: string | null;
  address: string | null;
  postal: string | null;
  delivery_date: string | null; // YYYY-MM-DD
  flavour: string | null;
  notes: string | null;
  items: OrderLine[];
  subtotal: number;
  delivery_fee: number;
  discount: number;
  total: number;
  stripe_session: string | null;
  payment_intent: string | null;
  paid_at: string | null;
  preparing_at: string | null;
  out_for_delivery_at: string | null;
  delivered_at: string | null;
  staff_notes: string | null;
  emails: MailLog[];
}
export type NewOrder = Omit<Order, "id" | "order_no" | "created_at">;

/** A row of public.products: a change to a built-in product, or a product added in the back office. */
export interface ProductRow {
  slug: string;
  custom: boolean;
  name: string | null;
  name_zh: string | null;
  description: string | null;
  description_zh: string | null;
  collection: string | null;
  group_id: string | null;
  image: string | null;
  badge: string | null;
  variants: Variant[] | null;
  hidden: boolean;
  featured: boolean | null;
  stock: number | null;
  updated_at?: string;
  updated_by?: string | null;
}

export interface Admin {
  id: string;
  email: string;
}
export interface Session {
  access_token: string;
  refresh_token: string;
  email: string;
}
