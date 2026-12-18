/* POST /api/store  { action, ... }   The back office at /store talks only to this.
     status                           → { mode, mail }                  is the back office connected?
     login   { email, password }      → { access_token, refresh_token, email }   (only logins listed in public.admins)
     refresh { refresh_token }        → same
     list                             → { orders, rows }                everything the screens are worked out from
     move    { id, status, email }    → { order, emailed }              next step for an order; email: tell the customer
     note    { id, staff_notes }      → { order }
     edit    { id, delivery_date }    → { order }
     resend  { id, kind }             → { order, emailed, error }
     create  { order }                → { order }                       an order taken outside the shop: no Stripe, no emails
     product-save  { slug?, product } → { rows, slug }                  change a product, or add one (no slug)
     product-reset { slug }           → { rows }                        built-in: back to the original; added product: remove it
     upload  { type, data }           → { url }                         a product photo (base64)
   Every action but status, login and refresh needs  Authorization: Bearer <access_token>. */
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { mergeAll } from "@/lib/catalogue";
import { collections, products as builtIn, type Variant } from "@/lib/products";
import { cnyGroups } from "@/data/cny2027";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import * as db from "@/lib/backoffice/db";
import { MODE, SB_URL, dbReady, mailReady } from "@/lib/backoffice/env";
import { isIsoDate } from "@/lib/backoffice/dates";
import { CUSTOMER_MAILS, MAIL, NOTIFY, logged, send } from "@/lib/backoffice/mail";
import { manualOrder, type ManualInput } from "@/lib/backoffice/orders";
import type { MailLog, Order, OrderStatus, ProductRow } from "@/lib/backoffice/types";

export const dynamic = "force-dynamic";

const STATUSES: OrderStatus[] = ["new", "preparing", "out_for_delivery", "delivered", "cancelled"];
const STAMP: Partial<Record<OrderStatus, "preparing_at" | "out_for_delivery_at" | "delivered_at">> = {
  preparing: "preparing_at",
  out_for_delivery: "out_for_delivery_at",
  delivered: "delivered_at",
};
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const clip = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const siteOf = (req: Request) => (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
const fresh = () => revalidateTag(db.CATALOGUE_TAG, { expire: 0 });

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) ?? {};
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const action = String(b.action ?? "");
  if (action === "status") return json({ mode: MODE, mail: mailReady() });
  if (!dbReady()) return json({ error: "The back office is not connected to Supabase yet." }, 503);

  try {
    if (action === "login" || action === "refresh") {
      if (!rateLimit(`store-login:${clientIp(req)}`, action === "login" ? 8 : 60, 10 * 60 * 1000)) {
        return json({ error: "Too many tries. Please wait a few minutes." }, 429);
      }
      const r =
        action === "login"
          ? await db.signIn("password", { email: clip(b.email, 200), password: String(b.password ?? "") })
          : await db.signIn("refresh_token", { refresh_token: String(b.refresh_token ?? "") });
      return "error" in r ? json({ error: r.error }, r.status) : json(r.session);
    }

    const who = await db.adminFrom((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
    if (!who) return json({ error: "Please sign in again." }, 401);

    if (action === "list") {
      const [orders, rows] = await Promise.all([db.listOrders(), db.productRows(true)]);
      return json({ orders, rows, mail: mailReady(), mode: MODE });
    }

    /* ── products ── */
    if (action === "upload") {
      const type = String(b.type ?? "");
      const bytes = Buffer.from(String(b.data ?? ""), "base64");
      if (!bytes.length || bytes.length > 4 * 1024 * 1024) return json({ error: "That photo is too large. Use one under 4 MB." }, 400);
      return json({ url: await db.uploadImage(bytes, type) });
    }
    if (action === "product-save") {
      const rows = await db.productRows(true);
      const made = productRow(b.slug ? String(b.slug) : null, (b.product ?? {}) as ProductInput, rows, who.email);
      if ("error" in made) return json({ error: made.error }, 400);
      await db.saveProductRow(made.row);
      fresh();
      return json({ rows: await db.productRows(true), slug: made.row.slug });
    }
    if (action === "product-reset") {
      await db.deleteProductRow(String(b.slug ?? ""));
      fresh();
      return json({ rows: await db.productRows(true) });
    }

    /* ── orders ── */
    if (action === "create") {
      const m = manualOrder((b.order ?? {}) as ManualInput, mergeAll(await db.productRows(true)), who.email);
      if ("error" in m) return json({ error: m.error }, 400);
      const order = await db.insertOrder(m.row);
      if (!order) return json({ error: "The order could not be saved. Please try again." }, 500);
      await restock(order, 1);
      return json({ order });
    }

    const id = String(b.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "No such order." }, 404);

    if (action === "note") {
      const order = await db.patchOrder(id, { staff_notes: clip(b.staff_notes, 2000) || null });
      return order ? json({ order }) : json({ error: "No such order." }, 404);
    }
    if (action === "edit") {
      if (!isIsoDate(b.delivery_date)) return json({ error: "Choose a date." }, 400);
      const order = await db.patchOrder(id, { delivery_date: b.delivery_date });
      return order ? json({ order }) : json({ error: "No such order." }, 404);
    }

    if (action === "move") {
      const status = b.status as OrderStatus;
      if (!STATUSES.includes(status)) return json({ error: "Unknown step." }, 400);
      const before = await db.orderById(id);
      if (!before) return json({ error: "No such order." }, 404);
      const patch: Partial<Order> = { status };
      const stamp = STAMP[status];
      if (stamp) patch[stamp] = new Date().toISOString();
      let order = await db.patchOrder(id, patch);
      if (!order) return json({ error: "No such order." }, 404);
      // a cancelled order gives its units back; restoring it takes them again
      if (status === "cancelled" && before.status !== "cancelled") await restock(order, -1);
      if (status !== "cancelled" && before.status === "cancelled") await restock(order, 1);

      const sent: MailLog[] = [];
      let emailed = false;
      if (b.email && MAIL[status] && order.email) {
        const r = await send(order.email, MAIL[status](order, siteOf(req)));
        emailed = r.ok;
        sent.push(logged(status, order.email, r, who.email));
      }
      if (status === "delivered" && NOTIFY) {
        sent.push(logged("delivered_notify", NOTIFY, await send(NOTIFY, MAIL.delivered_notify(order, siteOf(req), who.email)), who.email));
      }
      if (sent.length) order = (await db.patchOrder(id, { emails: [...(order.emails ?? []), ...sent] })) ?? order;
      return json({ order, emailed });
    }

    if (action === "resend") {
      const kind = String(b.kind ?? "");
      if (!CUSTOMER_MAILS.includes(kind)) return json({ error: "Unknown email." }, 400);
      const o = await db.orderById(id);
      if (!o) return json({ error: "No such order." }, 404);
      const r = await send(o.email, MAIL[kind](o, siteOf(req)));
      const order = (await db.patchOrder(id, { emails: [...(o.emails ?? []), logged(kind, o.email, r, who.email)] })) ?? o;
      return json({ order, emailed: r.ok, error: r.error ?? null });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    console.error("[store]", action, e instanceof Error ? e.message : e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

/** direction 1: take the order's units off stock. -1: put them back. */
async function restock(order: Order, direction: 1 | -1) {
  await Promise.all(order.items.filter((l) => l.slug).map((l) => db.takeStock(l.slug, l.qty * direction).catch((e) => console.error("[store] stock", l.slug, e))));
  fresh();
}

/* ───────────── a product as typed into the back office ───────────── */
interface ProductInput {
  name?: string;
  nameZh?: string;
  description?: string;
  descriptionZh?: string;
  collection?: string;
  group?: string;
  image?: string;
  badge?: string;
  variants?: { id?: string; label?: string; note?: string; price?: number }[];
  hidden?: boolean;
  featured?: boolean;
  stock?: number | null | "";
}
const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const okImage = (src: string) =>
  /^\/(images|store-uploads)\/[\w\-./%() ]+$/.test(src) || (!!SB_URL && src.startsWith(`${SB_URL}/storage/v1/object/public/product-images/`));

function productRow(slug: string | null, p: ProductInput, rows: ProductRow[], by: string): { row: ProductRow } | { error: string } {
  const base = slug ? builtIn.find((x) => x.slug === slug) : undefined;
  const existing = slug ? rows.find((r) => r.slug === slug) : undefined;
  if (slug && !base && !existing?.custom) return { error: "That product is not in the shop any more. Refresh and try again." };
  const custom = !base;

  const name = clip(p.name, 160);
  if (!name) return { error: "Give the product a name." };
  const collection = custom ? String(p.collection ?? "") : base!.collection;
  if (!(collection in collections)) return { error: "Choose which part of the shop it belongs to." };
  const image = clip(p.image, 500);
  if (!image) return { error: "Add a photo." };
  if (!okImage(image)) return { error: "Upload the photo here rather than linking to one." };

  const seen = new Set<string>();
  const variants: Variant[] = [];
  for (const v of Array.isArray(p.variants) ? p.variants.slice(0, 12) : []) {
    const label = clip(v?.label, 60);
    const price = Number(v?.price);
    if (!label) return { error: "Each size or option needs a name (for one-size items, the pack size, e.g. ±350g)." };
    if (!Number.isInteger(price) || price < 50 || price > 5_000_000) return { error: `Check the price for “${label}”.` };
    let id = clip(v?.id, 40).replace(/[^a-zA-Z0-9_-]/g, "") || slugify(label) || "option";
    while (seen.has(id)) id += "-2";
    seen.add(id);
    const note = clip(v?.note, 60);
    variants.push({ id, label, price, ...(note ? { note } : {}) });
  }
  if (!variants.length) return { error: "Add at least one price." };

  const stock = p.stock === "" || p.stock === null || p.stock === undefined ? null : Number(p.stock);
  if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 100_000)) return { error: "Stock must be a whole number, or empty if you do not count it." };
  const group = collection === "cny" && cnyGroups.some((g) => g.id === p.group) ? String(p.group) : null;

  let finalSlug = slug;
  if (!finalSlug) {
    const root = slugify(name) || "product";
    const taken = new Set([...builtIn.map((x) => x.slug), ...rows.map((r) => r.slug)]);
    finalSlug = root.length > 1 ? root : `${root}-item`;
    for (let i = 2; taken.has(finalSlug); i++) finalSlug = `${root}-${i}`;
  }
  return {
    row: {
      slug: finalSlug,
      custom,
      name,
      name_zh: clip(p.nameZh, 160) || null,
      description: clip(p.description, 1200) || (custom ? "" : null),
      description_zh: clip(p.descriptionZh, 1200) || null,
      collection,
      group_id: group,
      image,
      badge: clip(p.badge, 40), // "" = no badge
      variants,
      hidden: !!p.hidden,
      featured: !!p.featured,
      stock,
      updated_by: by,
    },
  };
}
