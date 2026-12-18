// Turning a paid Stripe checkout into an order on the board, and orders typed in by staff.
import type Stripe from "stripe";
import { revalidateTag } from "next/cache";
import { site } from "@/data/site";
import { getStripe } from "@/lib/stripe";
import { mergeAll } from "@/lib/catalogue";
import type { Product } from "@/lib/products";
import { isIsoDate } from "./dates";
import { dbReady } from "./env";
import * as db from "./db";
import { MAIL, NOTIFY, logged, send } from "./mail";
import type { NewOrder, Order, OrderLine, OrderStatus } from "./types";

const clip = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
export const FLAVOURS: Record<string, string> = { vanilla: "Vanilla", chocolate: "Chocolate", pandan: "Pandan", redvelvet: "Red velvet", oreo: "Oreo" };

/** The order a paid Checkout Session stands for. Pure: everything comes from what Stripe returned. */
export function orderFromSession(s: Stripe.Checkout.Session, lines: Stripe.LineItem[], catalogue: Product[]): NewOrder {
  const items: OrderLine[] = lines.map((l) => {
    const sp = l.price?.product;
    const meta = sp && typeof sp === "object" && !("deleted" in sp && sp.deleted) ? (sp as Stripe.Product).metadata ?? {} : {};
    const product = catalogue.find((p) => p.slug === meta.slug);
    const variant = product?.variants.find((v) => v.id === meta.variant);
    const qty = l.quantity ?? 1;
    return {
      slug: meta.slug ?? "",
      variant: meta.variant ?? "",
      name: clip(product?.name ?? l.description, 200),
      label: clip(variant?.label ?? "", 80),
      ...(meta.message ? { message: clip(meta.message, 80) } : {}),
      price: l.price?.unit_amount ?? Math.round(l.amount_subtotal / Math.max(qty, 1)),
      qty,
    };
  });

  const ship = s.collected_information?.shipping_details ?? null;
  const addr = ship?.address ?? s.customer_details?.address ?? null;
  const rate = s.shipping_cost?.shipping_rate;
  const rateObj = rate && typeof rate === "object" ? rate : null;
  const collect = rateObj ? rateObj.metadata?.method === "collection" || /^self/i.test(rateObj.display_name ?? "") : false;

  const field = (key: string) => s.custom_fields?.find((f) => f.key === key);
  const flavour = field("flavour")?.dropdown?.value;
  const typedDate = field("collection_date")?.text?.value; // checkouts opened before the date picker
  const date = s.metadata?.date;

  return {
    status: "new",
    source: "shop",
    name: clip(ship?.name || s.customer_details?.name || "Customer", 120),
    phone: clip(s.customer_details?.phone, 40),
    email: clip(s.customer_details?.email, 200),
    fulfilment: collect ? "collection" : "delivery",
    outlet: collect ? clip(rateObj?.metadata?.outlet, 60) || null : null,
    address: collect ? null : clip([addr?.line1, addr?.line2].filter(Boolean).join(", "), 400) || null,
    postal: collect ? null : clip(addr?.postal_code, 12) || null,
    delivery_date: isIsoDate(date) ? date : null,
    flavour: flavour ? FLAVOURS[flavour] ?? flavour : null,
    notes: !isIsoDate(date) && typedDate ? clip(`Date the customer typed: ${typedDate}`, 1000) : null,
    items,
    subtotal: s.amount_subtotal ?? 0,
    delivery_fee: s.shipping_cost?.amount_total ?? 0,
    discount: s.total_details?.amount_discount ?? 0,
    total: s.amount_total ?? 0,
    stripe_session: s.id,
    payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null,
    paid_at: new Date().toISOString(),
    preparing_at: null,
    out_for_delivery_at: null,
    delivered_at: null,
    staff_notes: null,
    emails: [],
  };
}

/**
 * A Checkout Session has been paid: it becomes a "new" order and both emails go out, exactly once.
 * The session is always read back from Stripe, so a made-up message cannot create an order.
 * Called by the Stripe webhook and by the thank-you page, whichever gets there first.
 */
export async function settle(sessionId: string | null | undefined, siteUrl: string): Promise<Order | null> {
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  const stripe = getStripe();
  if (!stripe || !dbReady()) return null;
  const s = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["shipping_cost.shipping_rate"] });
  if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") return null;
  const already = await db.orderBySession(sessionId);
  if (already) return already;

  const lines = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 100, expand: ["data.price.product"] });
  const made = await db.insertOrder(orderFromSession(s, lines.data, mergeAll(await db.productRows(true))));
  if (!made) return db.orderBySession(sessionId); // another caller saved it a moment ago

  // only the caller that saved the order gets here, so stock and emails cannot happen twice
  await Promise.all(made.items.filter((l) => l.slug).map((l) => db.takeStock(l.slug, l.qty).catch((e) => console.error("[store] stock", l.slug, e))));
  revalidateTag(db.CATALOGUE_TAG, { expire: 0 });
  const sent = [logged("received", made.email, await send(made.email, MAIL.received(made, siteUrl)))];
  if (NOTIFY) sent.push(logged("notify", NOTIFY, await send(NOTIFY, MAIL.notify(made, siteUrl))));
  return (await db.patchOrder(made.id, { emails: sent }).catch(() => null)) ?? made;
}

/* ───────────── an order typed in by staff (phone, WhatsApp, walk-in) ───────────── */
export interface ManualInput {
  name?: string;
  phone?: string;
  email?: string;
  how?: string; // "delivery" or an outlet name
  address?: string;
  postal?: string;
  delivery_date?: string;
  flavour?: string;
  notes?: string;
  status?: string;
  paid?: number | string | null; // cents; blank = the full amount
  items?: { slug?: string; variant?: string; qty?: number; message?: string }[];
}
const ADD_STATUS: OrderStatus[] = ["new", "preparing", "out_for_delivery", "delivered"];

/** Answers { row } ready to save, or { error } in words staff can act on. */
export function manualOrder(c: ManualInput, catalogue: Product[], by: string): { row: NewOrder } | { error: string } {
  const items: OrderLine[] = [];
  for (const it of Array.isArray(c.items) ? c.items.slice(0, 50) : []) {
    const p = catalogue.find((x) => x.slug === it?.slug);
    const v = p?.variants.find((x) => x.id === it?.variant);
    const qty = Number(it?.qty);
    if (!p || !v || !Number.isInteger(qty) || qty < 1 || qty > 500) return { error: "One of the items is not in the shop any more. Close this form and open it again." };
    const message = clip(it?.message, 80);
    items.push({ slug: p.slug, variant: v.id, name: p.name, label: v.label, price: v.price, qty, ...(message ? { message } : {}) });
  }
  if (!items.length) return { error: "Add at least one item." };
  const name = clip(c.name, 120);
  const phone = clip(c.phone, 40);
  const email = clip(c.email, 200);
  if (!name) return { error: "Add the customer’s name." };
  if (phone.replace(/\D/g, "").length < 8) return { error: "Add the customer’s mobile number." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email address does not look right. Leave it empty if they have none." };
  const outlet = site.outlets.find((o) => o.name === c.how)?.name ?? null;
  const collect = !!outlet;
  const address = clip(c.address, 400);
  const postal = clip(c.postal, 6);
  if (!collect) {
    if (c.how !== "delivery") return { error: "Choose delivery or a collection outlet." };
    if (address.length < 3) return { error: "Add the delivery address." };
    if (!/^\d{6}$/.test(postal)) return { error: "Add a 6-digit postal code." };
  }
  // any real day, past or future: these orders were taken elsewhere, so the shop's notice rule does not apply
  if (!isIsoDate(c.delivery_date)) return { error: `Choose the ${collect ? "collection" : "delivery"} date.` };
  const status = ADD_STATUS.includes(c.status as OrderStatus) ? (c.status as OrderStatus) : "new";
  const subtotal = items.reduce((n, l) => n + l.price * l.qty, 0);
  const fee = collect || subtotal >= site.freeDeliveryFrom ? 0 : site.deliveryFee;
  const full = subtotal + fee;
  const paid = c.paid === undefined || c.paid === null || c.paid === "" ? full : Number(c.paid);
  if (!Number.isInteger(paid) || paid < 0 || paid > full) return { error: `Amount paid must be between S$0 and S$${(full / 100).toFixed(2)}.` };
  const now = new Date().toISOString();
  return {
    row: {
      status,
      source: "manual",
      name,
      phone,
      email,
      fulfilment: collect ? "collection" : "delivery",
      outlet,
      address: collect ? null : address,
      postal: collect ? null : postal,
      delivery_date: c.delivery_date,
      flavour: clip(c.flavour, 80) || null,
      notes: clip(c.notes, 1000) || null,
      items,
      subtotal,
      delivery_fee: fee,
      discount: full - paid,
      total: paid,
      stripe_session: null,
      payment_intent: null,
      paid_at: now,
      preparing_at: null,
      out_for_delivery_at: null,
      delivered_at: null,
      staff_notes: null,
      emails: [{ kind: "manual", by, at: now }], // not an email: marks the order as typed in by staff, and by whom
    },
  };
}
