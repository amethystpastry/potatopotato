// Where orders and product changes are kept. Two backends behind one set of functions:
//   Supabase (the real one) through its REST API with the secret key, which skips the table rules,
//   so this file must only ever run on the server; and a local file for previewing on this computer.
import { MODE, SB_PUBLIC, SB_SECRET, SB_URL } from "./env";
import type { Admin, NewOrder, Order, ProductRow, Session } from "./types";
import * as local from "./localDb";

/** Cache tag for everything the shop pages read from public.products. */
export const CATALOGUE_TAG = "catalogue";

const ORDER_FIELDS =
  "id,order_no,created_at,status,source,name,phone,email,fulfilment,outlet,address,postal,delivery_date,flavour,notes,items,subtotal,delivery_fee,discount,total,stripe_session,payment_intent,paid_at,preparing_at,out_for_delivery_at,delivered_at,staff_notes,emails";
const PRODUCT_FIELDS = "slug,custom,name,name_zh,description,description_zh,collection,group_id,image,badge,variants,hidden,featured,stock";

interface RestOptions {
  method?: string;
  body?: unknown;
  prefer?: string;
  next?: { revalidate?: number; tags?: string[] };
}
async function rest<T>(path: string, { method = "GET", body, prefer, next }: RestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { apikey: SB_SECRET, Authorization: `Bearer ${SB_SECRET}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SB_URL}/rest/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    ...(next ? { next } : { cache: "no-store" as const }),
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error((data && (data.message || data.error)) || `Database error ${r.status}`);
  return data as T;
}
async function auth(path: string, opts: { body?: unknown; token?: string } = {}) {
  const key = SB_PUBLIC || SB_SECRET;
  const r = await fetch(`${SB_URL}/auth/v1${path}`, {
    method: opts.body ? "POST" : "GET",
    headers: { apikey: key, Authorization: `Bearer ${opts.token || key}`, "Content-Type": "application/json" },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  return { ok: r.ok, status: r.status, data: (await r.json().catch(() => ({}))) as Record<string, string> };
}
const q = encodeURIComponent;

/* ───────────── staff logins ───────────── */

/** The signed-in account behind this access token, if it is listed in public.admins. */
export async function adminFrom(token: string): Promise<Admin | null> {
  if (!token) return null;
  if (MODE === "preview") return local.adminFrom(token);
  if (MODE !== "supabase") return null;
  const u = await auth("/user", { token });
  if (!u.ok || !u.data.id) return null;
  const rows = await rest<{ user_id: string }[]>(`/admins?select=user_id&user_id=eq.${q(u.data.id)}`);
  return rows.length ? { id: u.data.id, email: u.data.email } : null;
}

export type SignInResult = { session: Session } | { error: string; status: number };
export async function signIn(grant: "password" | "refresh_token", body: Record<string, string>): Promise<SignInResult> {
  if (MODE === "preview") return local.signIn();
  const r = await auth(`/token?grant_type=${grant}`, { body });
  if (!r.ok || !r.data.access_token) {
    const d = r.data;
    const said = `${d.error_code || d.code || d.error || ""} ${d.msg || d.message || d.error_description || ""}`;
    console.error("[store] sign-in refused", r.status, said);
    if (grant !== "password") return { error: "Please sign in again.", status: 401 };
    if (/email_not_confirmed/i.test(said)) return { error: 'This login is not confirmed yet. In Supabase > Authentication > Users, confirm the user (or recreate it with "Auto Confirm User" ticked).', status: 401 };
    if (/api key|apikey|no_authorization|invalid_api/i.test(said)) return { error: "The website cannot reach Supabase sign-in: check SUPABASE_PUBLISHABLE_KEY in Vercel.", status: 503 };
    if (/disabled|signups not allowed|provider/i.test(said)) return { error: "Email sign-in is switched off in Supabase > Authentication > Sign In / Providers > Email.", status: 401 };
    return { error: "Wrong email or password.", status: 401 };
  }
  const who = await adminFrom(r.data.access_token);
  if (!who) return { error: 'Signed in, but this login is not in the admins table yet. Run the "insert into public.admins" query in Supabase.', status: 403 };
  return { session: { access_token: r.data.access_token, refresh_token: r.data.refresh_token, email: who.email } };
}

/* ───────────── orders ───────────── */

export async function listOrders(): Promise<Order[]> {
  if (MODE === "preview") return local.listOrders();
  return rest<Order[]>(`/orders?select=${ORDER_FIELDS}&order=order_no.desc&limit=1000`);
}
export async function orderById(id: string): Promise<Order | null> {
  if (MODE === "preview") return local.orderById(id);
  return (await rest<Order[]>(`/orders?select=${ORDER_FIELDS}&id=eq.${q(id)}`))[0] ?? null;
}
export async function orderBySession(sessionId: string): Promise<Order | null> {
  if (MODE === "preview") return local.orderBySession(sessionId);
  return (await rest<Order[]>(`/orders?select=${ORDER_FIELDS}&stripe_session=eq.${q(sessionId)}`))[0] ?? null;
}
/** Saves an order. Answers null when an order for the same Stripe payment is already saved. */
export async function insertOrder(row: NewOrder): Promise<Order | null> {
  if (MODE === "preview") return local.insertOrder(row);
  const made = await rest<Order[]>(`/orders?select=${ORDER_FIELDS}${row.stripe_session ? "&on_conflict=stripe_session" : ""}`, {
    method: "POST",
    prefer: `return=representation${row.stripe_session ? ",resolution=ignore-duplicates" : ""}`,
    body: row,
  });
  return made[0] ?? null;
}
export async function patchOrder(id: string, patch: Partial<Order>): Promise<Order | null> {
  if (MODE === "preview") return local.patchOrder(id, patch);
  return (await rest<Order[]>(`/orders?id=eq.${q(id)}&select=${ORDER_FIELDS}`, { method: "PATCH", prefer: "return=representation", body: patch }))[0] ?? null;
}

/* ───────────── products ───────────── */

/** `fresh`: straight from the database (checkout, the back office). Otherwise cached for the shop pages. */
export async function productRows(fresh = false): Promise<ProductRow[]> {
  if (MODE === "preview") return local.productRows();
  if (MODE !== "supabase") return [];
  return rest<ProductRow[]>(`/products?select=${PRODUCT_FIELDS}&order=slug.asc&limit=2000`, fresh ? {} : { next: { revalidate: 300, tags: [CATALOGUE_TAG] } });
}
export async function saveProductRow(row: ProductRow): Promise<void> {
  if (MODE === "preview") return local.saveProductRow(row);
  await rest("/products?on_conflict=slug", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: row });
}
export async function deleteProductRow(slug: string): Promise<void> {
  if (MODE === "preview") return local.deleteProductRow(slug);
  await rest(`/products?slug=eq.${q(slug)}`, { method: "DELETE" });
}
/** Takes units off a stock-counted product (never below 0). A negative number puts them back. */
export async function takeStock(slug: string, qty: number): Promise<void> {
  if (MODE === "preview") return local.takeStock(slug, qty);
  await rest("/rpc/take_stock", { method: "POST", body: { p_slug: slug, p_qty: qty } });
}

/* ───────────── product photos ───────────── */

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** Stores a photo and answers the address the shop can show it from. */
export async function uploadImage(bytes: Buffer, type: string): Promise<string> {
  const ext = EXT[type];
  if (!ext) throw new Error("Use a JPG, PNG or WebP photo.");
  const name = `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  if (MODE === "preview") return local.uploadImage(name, bytes);
  const r = await fetch(`${SB_URL}/storage/v1/object/product-images/${name}`, {
    method: "POST",
    headers: { apikey: SB_SECRET, Authorization: `Bearer ${SB_SECRET}`, "Content-Type": type, "Cache-Control": "max-age=31536000" },
    body: new Uint8Array(bytes),
    cache: "no-store",
  });
  if (!r.ok) {
    console.error("[store] photo upload refused", r.status, (await r.text()).slice(0, 200));
    throw new Error('The photo could not be saved. Check that the "product-images" bucket exists in Supabase > Storage.');
  }
  return `${SB_URL}/storage/v1/object/public/product-images/${name}`;
}
