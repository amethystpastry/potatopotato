// Small helpers for the back office screens.
import { addDays, orderRef, sgToday } from "@/lib/backoffice/dates";
import type { Order, OrderStatus } from "@/lib/backoffice/types";

export const money = (c: number | null | undefined) => `S$${((c ?? 0) / 100).toFixed(2)}`;
export const isCollect = (o: Order) => o.fulfilment === "collection";
export const live = (o: Order) => o.status !== "cancelled";
export const ref = orderRef;

// the four steps; self-collection orders use their own words for the last two
export const STEPS: OrderStatus[] = ["new", "preparing", "out_for_delivery", "delivered"];
export const label = (status: OrderStatus, o?: Order) => {
  if (o && isCollect(o)) {
    if (status === "out_for_delivery") return "Ready to collect";
    if (status === "delivered") return "Collected";
  }
  return { new: "New", preparing: "Preparing", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" }[status];
};
export const goLabel = (to: OrderStatus, o: Order) =>
  isCollect(o) && to === "out_for_delivery"
    ? "Ready for collection"
    : isCollect(o) && to === "delivered"
      ? "Mark collected"
      : { preparing: "Confirm & start preparing", out_for_delivery: "Out for delivery", delivered: "Mark delivered" }[to as "preparing"];
/** The same step in a word or two, for the small button on a board card. */
export const goShort = (to: OrderStatus, o: Order) =>
  ({ preparing: "Confirm", out_for_delivery: isCollect(o) ? "Ready" : "Send out", delivered: isCollect(o) ? "Collected" : "Delivered" })[to as "preparing"];
export const nextOf = (s: OrderStatus): OrderStatus | undefined => STEPS[STEPS.indexOf(s) + 1];
export const prevOf = (s: OrderStatus): OrderStatus | undefined => (STEPS.indexOf(s) > 0 ? STEPS[STEPS.indexOf(s) - 1] : undefined);

export const fmtDay = (iso: string, opt: Intl.DateTimeFormatOptions = {}) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC", ...opt });
export const fmtTime = (ts: string | null | undefined) =>
  ts ? new Date(ts).toLocaleString("en-SG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" }) : "";
/** Sorting key for an order's day: orders with no date yet come first, so they get noticed. */
export const dayKey = (o: Order) => o.delivery_date ?? "0000-00-00";
export const daysAway = (iso: string) => Math.round((Date.parse(iso) - Date.parse(sgToday())) / 86400e3);
export { addDays, sgToday };

export const addr = (o: Order) =>
  isCollect(o) ? `Self collection${o.outlet ? ` at ${o.outlet}` : ""}` : [o.address, o.postal ? `Singapore ${o.postal}` : ""].filter(Boolean).join(", ");
export const wa = (phone: string) => {
  const n = String(phone).replace(/\D/g, "");
  return n.length === 8 ? "65" + n : n;
};
export const lineName = (l: Order["items"][number]) => `${l.name}${l.label ? ` · ${l.label}` : ""}`;
export const itemsShort = (o: Order) => o.items.map((l) => `${l.qty}× ${l.name}`).join(", ");
export const paidAt = (o: Order) => o.paid_at ?? o.created_at;

/** A message the owner can send from their own WhatsApp about where the order is. */
export const waText = (o: Order) => {
  const hi = `Hi ${o.name.split(" ")[0]}, this is Amethyst Pastry & Cakes.`;
  const when = o.delivery_date ? fmtDay(o.delivery_date, { weekday: "long" }) : "";
  const what: Record<OrderStatus, string> = {
    new: `We have received your order ${ref(o)}${when ? ` for ${when}` : ""}. Thank you!`,
    preparing: `Your order ${ref(o)} is confirmed and we are preparing it${when ? ` for ${when}` : ""}.`,
    out_for_delivery: isCollect(o) ? `Your order ${ref(o)} is ready for collection${o.outlet ? ` at our ${o.outlet} outlet` : ""}.` : `Your order ${ref(o)} is on its way to you.`,
    delivered: `Your order ${ref(o)} has been ${isCollect(o) ? "collected" : "delivered"}. Thank you, and enjoy!`,
    cancelled: `Your order ${ref(o)} has been cancelled. Please message us if you have any questions.`,
  };
  return `${hi} ${what[o.status]}`;
};

/* ── customers, worked out from the orders (by mobile number, else email) ── */
export interface Customer {
  key: string;
  name: string;
  phone: string;
  email: string;
  orders: Order[];
  spent: number;
  count: number;
  last: string;
  addresses: string[];
}
export const customerKey = (o: Order) => o.phone.replace(/\D/g, "").slice(-8) || o.email.trim().toLowerCase();
export function customersOf(orders: Order[]): Customer[] {
  const by = new Map<string, Customer>();
  for (const o of orders) {
    const k = customerKey(o);
    if (!k) continue;
    let c = by.get(k);
    if (!c) by.set(k, (c = { key: k, name: o.name, phone: o.phone, email: o.email, orders: [], spent: 0, count: 0, last: paidAt(o), addresses: [] }));
    c.orders.push(o);
    if (paidAt(o) >= c.last) Object.assign(c, { last: paidAt(o), name: o.name, phone: o.phone, email: o.email || c.email });
    if (live(o)) {
      c.spent += o.total;
      c.count++;
    }
    if (!isCollect(o) && !c.addresses.includes(addr(o))) c.addresses.push(addr(o));
  }
  return [...by.values()].sort((a, b) => b.last.localeCompare(a.last));
}

/** Saves rows as a spreadsheet file (CSV that Excel and Numbers open). */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    // a leading = + - @ would be run as a formula by a spreadsheet: keep it as text
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
