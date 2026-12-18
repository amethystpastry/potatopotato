// The stand-in database for previewing the back office on this computer (`next dev` with no Supabase
// connected). Everything lives in .data/store-preview.json, which is not committed. It is filled with
// made-up sample orders the first time it is opened. A deployed site never uses this file.
import { promises as fs } from "node:fs";
import path from "node:path";
import { products } from "@/lib/products";
import { addDays, sgToday } from "./dates";
import type { Admin, NewOrder, Order, OrderLine, OrderStatus, ProductRow } from "./types";
import type { SignInResult } from "./db";

const FILE = path.join(process.cwd(), ".data", "store-preview.json");
const UPLOADS = path.join(process.cwd(), "public", "store-uploads");
const TOKEN = "preview-on-this-computer";
const ADMIN: Admin = { id: "preview", email: "preview@this-computer" };

interface Data {
  seq: number;
  orders: Order[];
  products: ProductRow[];
}

let queue: Promise<unknown> = Promise.resolve();
/** One read-change-write at a time, so two requests cannot overwrite each other. */
function change<T>(fn: (d: Data) => T): Promise<T> {
  const run = queue.then(async () => {
    const d = await read();
    const out = fn(d);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(d, null, 1));
    return out;
  });
  queue = run.catch(() => {});
  return run;
}
async function read(): Promise<Data> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8")) as Data;
  } catch {
    return seed();
  }
}

export const adminFrom = (token: string) => (token === TOKEN ? ADMIN : null);
export const signIn = (): SignInResult => ({ session: { access_token: TOKEN, refresh_token: TOKEN, email: ADMIN.email } });

export const listOrders = async () => (await change((d) => d.orders)).slice().sort((a, b) => b.order_no - a.order_no);
export const orderById = async (id: string) => (await read()).orders.find((o) => o.id === id) ?? null;
export const orderBySession = async (id: string) => (await read()).orders.find((o) => o.stripe_session === id) ?? null;
export const insertOrder = (row: NewOrder) =>
  change((d) => {
    if (row.stripe_session && d.orders.some((o) => o.stripe_session === row.stripe_session)) return null;
    const o: Order = { ...row, id: crypto.randomUUID(), order_no: d.seq++, created_at: new Date().toISOString() };
    d.orders.push(o);
    return o;
  });
export const patchOrder = (id: string, patch: Partial<Order>) =>
  change((d) => {
    const o = d.orders.find((x) => x.id === id);
    if (!o) return null;
    Object.assign(o, patch);
    return o;
  });

export const productRows = async () => (await read()).products;
export const saveProductRow = (row: ProductRow) =>
  change((d) => {
    d.products = [...d.products.filter((p) => p.slug !== row.slug), { ...row, updated_at: new Date().toISOString() }];
  });
export const deleteProductRow = (slug: string) =>
  change((d) => {
    d.products = d.products.filter((p) => p.slug !== slug);
  });
export const takeStock = (slug: string, qty: number) =>
  change((d) => {
    const p = d.products.find((x) => x.slug === slug);
    if (p && p.stock !== null) p.stock = Math.max(0, p.stock - qty);
  });

export async function uploadImage(name: string, bytes: Buffer) {
  await fs.mkdir(UPLOADS, { recursive: true });
  await fs.writeFile(path.join(UPLOADS, name), bytes);
  return `/store-uploads/${name}`;
}

/* ───────────── made-up sample orders ───────────── */
function seed(): Data {
  const today = sgToday();
  const pick = (slug: string, qty: number, variant = 0, message?: string): OrderLine => {
    const p = products.find((x) => x.slug === slug) ?? products[0];
    const v = p.variants[variant] ?? p.variants[0];
    return { slug: p.slug, variant: v.id, name: p.name, label: v.label, price: v.price, qty, ...(message ? { message } : {}) };
  };
  const cake = products.find((p) => p.category === "cakes")?.slug ?? products[0].slug;
  const cake2 = products.filter((p) => p.category === "cakes")[7]?.slug ?? cake;
  // [customer, mobile, how, day offset, status, paid days ago, lines, note]
  const sample: [string, string, "delivery" | "Greenridge" | "Woodlands", number, OrderStatus, number, OrderLine[], string?][] = [
    ["Mei Ling Tan (sample)", "9000 0001", "delivery", 0, "out_for_delivery", 4, [pick("pineapple-ball", 4), pick("mini-love-letters", 2)]],
    ["Farah Ismail (sample)", "9000 0002", "Greenridge", 0, "preparing", 3, [pick(cake, 1, 1, "Happy Birthday Aisha")], "Less sweet please"],
    ["Daniel Koh (sample)", "9000 0003", "Woodlands", 1, "preparing", 3, [pick("pineapple-cheese", 2), pick("almond-cookies", 2), pick("truffle-samosa", 1)]],
    ["Priya Nair (sample)", "9000 0004", "delivery", 2, "new", 1, [pick("pineapple-ball", 6), pick("kueh-bangkit-sago", 3), pick("arrowhead-chips", 4)], "Corporate gifts, please pack in 3 bags"],
    ["Jason Lim (sample)", "9000 0005", "delivery", 3, "new", 0, [pick(cake2, 1, 2, "Congratulations Wei & Jun")]],
    ["Siti Rahman (sample)", "9000 0006", "Greenridge", 4, "new", 0, [pick("pineapple-blossom-tart", 2), pick("crispy-thin-almond-slice", 2)]],
    ["Mei Ling Tan (sample)", "9000 0001", "delivery", -6, "delivered", 10, [pick("pineapple-ball", 2), pick("seaweed-slice", 1)]],
    ["Grace Wong (sample)", "9000 0007", "Woodlands", -3, "delivered", 7, [pick(cake, 1, 0, "Happy 60th Mum")]],
    ["Arjun Mehta (sample)", "9000 0008", "delivery", -1, "delivered", 5, [pick("premium-prawn-sticks", 3), pick("mini-crispy-bahulu", 2), pick("peanut-cookies", 1)]],
    ["Chloe Ng (sample)", "9000 0009", "delivery", 5, "cancelled", 2, [pick("cranberry-cookies", 2)]],
  ];
  const ago = (days: number, hour: number) => new Date(Date.now() - days * 86400e3 - hour * 3600e3).toISOString();
  const orders: Order[] = sample.map(([name, phone, how, offset, status, paidAgo, items, notes], i) => {
    const subtotal = items.reduce((n, l) => n + l.price * l.qty, 0);
    const delivery = how === "delivery";
    const fee = delivery && subtotal < 15000 ? 1500 : 0;
    const paid = ago(paidAgo, i % 5);
    const past = (s: OrderStatus[]) => s.includes(status);
    return {
      id: crypto.randomUUID(),
      order_no: 1001 + i,
      created_at: paid,
      status,
      source: "shop",
      name,
      phone,
      email: `${name.replace(" (sample)", "").toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
      fulfilment: delivery ? "delivery" : "collection",
      outlet: delivery ? null : how,
      address: delivery ? `${10 + i * 7} Sample Street, #0${(i % 8) + 1}-1${i}` : null,
      postal: delivery ? `6${String(70000 + i * 137).padStart(5, "0")}` : null,
      delivery_date: addDays(today, offset),
      flavour: items[0].slug === cake || items[0].slug === cake2 ? ["Vanilla", "Chocolate", "Pandan"][i % 3] : null,
      notes: notes ?? null,
      items,
      subtotal,
      delivery_fee: fee,
      discount: 0,
      total: subtotal + fee,
      stripe_session: null,
      payment_intent: null,
      paid_at: paid,
      preparing_at: past(["preparing", "out_for_delivery", "delivered"]) ? ago(Math.max(paidAgo - 1, 0), 2) : null,
      out_for_delivery_at: past(["out_for_delivery", "delivered"]) ? ago(Math.max(-offset, 0), 3) : null,
      delivered_at: past(["delivered"]) ? ago(Math.max(-offset, 0), 1) : null,
      staff_notes: null,
      emails: [],
    };
  });
  return { seq: 1001 + orders.length, orders, products: [] };
}
