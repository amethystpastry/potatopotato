// Order emails through Resend. Optional: with no RESEND_API_KEY / MAIL_FROM nothing is sent and the
// back office says so. A failed email never undoes an order: it is logged on the order instead.
import { site } from "@/data/site";
import { MAIL_FROM, NOTIFY, REPLY_TO, RESEND, mailReady } from "./env";
import { orderRef } from "./dates";
import type { MailLog, Order } from "./types";

const money = (c: number) => `S$${(c / 100).toFixed(2)}`;
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
const longDate = (iso: string | null) =>
  iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-SG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "a date we will confirm with you";
const isCollect = (o: Order) => o.fulfilment === "collection";
const outletLine = (o: Order) => {
  const at = site.outlets.find((x) => x.name === o.outlet);
  return at ? `${at.name}: ${at.address}, ${at.postal}` : "Greenridge or Woodlands (we will confirm which with you)";
};
const fullAddress = (o: Order) => [o.address, o.postal ? `Singapore ${o.postal}` : ""].filter(Boolean).join(", ");
const first = (o: Order) => esc(o.name.split(" ")[0]);

export interface Mail {
  subject: string;
  html: string;
  text: string;
}
export type SendResult = { ok: boolean; id?: string; error?: string };

export async function send(to: string, mail: Mail): Promise<SendResult> {
  if (!mailReady()) return { ok: false, error: "Email is not set up yet." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: "No email address on this order." };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], ...(REPLY_TO ? { reply_to: REPLY_TO } : {}), subject: mail.subject, html: mail.html, text: mail.text }),
      cache: "no-store",
    });
    const d = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!r.ok) {
      console.error("[store] Resend refused", r.status, d.message ?? "");
      return { ok: false, error: String(d.message || `Resend answered ${r.status}`).slice(0, 200) };
    }
    return { ok: true, id: d.id };
  } catch (e) {
    console.error("[store] Resend request failed", e);
    return { ok: false, error: "Could not reach Resend." };
  }
}
/** One line for an order's email log. */
export const logged = (kind: string, to: string, r: SendResult, by?: string): MailLog => ({
  kind,
  to,
  sent: r.ok,
  ...(r.id ? { id: r.id } : {}),
  ...(r.error ? { error: r.error } : {}),
  ...(by ? { by } : {}),
  at: new Date().toISOString(),
});

/* ───────────── wording ───────────── */
const lineName = (l: Order["items"][number]) => `${l.name}${l.label ? ` (${l.label})` : ""}${l.message ? ` · “${l.message}”` : ""}`;
const itemsTable = (o: Order) =>
  o.items
    .map(
      (l) => `
  <tr><td style="padding:10px 0;border-bottom:1px solid #eee">${esc(l.qty)} × ${esc(lineName(l))}</td>
      <td style="padding:10px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${money(l.price * l.qty)}</td></tr>`,
    )
    .join("");
const totals = (o: Order) => `
  ${isCollect(o) ? "" : `<tr><td style="padding:10px 0">Delivery</td><td style="padding:10px 0;text-align:right">${o.delivery_fee ? money(o.delivery_fee) : "Free"}</td></tr>`}
  ${o.discount ? `<tr><td style="padding:10px 0">Discount</td><td style="padding:10px 0;text-align:right">−${money(o.discount)}</td></tr>` : ""}
  <tr><td style="padding:12px 0;font-weight:bold">Total paid</td><td style="padding:12px 0;text-align:right;font-weight:bold">${money(o.total)}</td></tr>`;

function layout(heading: string, intro: string, body: string) {
  // the header is the name in type, not an image: many mail apps block images by default
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(site.name)}</title></head><body style="margin:0;background:#f6f2fa;font-family:Helvetica,Arial,sans-serif;color:#1c1420">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f2fa;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff">
  <tr><td style="background:#5b2d8e;padding:26px;text-align:center"><span style="font-size:22px;letter-spacing:6px;color:#fff">${esc(site.chineseName)}</span><br><span style="font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#e6d9f5">${esc(site.name)}</span></td></tr>
  <tr><td style="padding:34px 30px 8px">
    <h1 style="margin:0 0 14px;font-weight:400;font-size:24px;line-height:1.3;color:#1c1420">${heading}</h1>
    <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#444">${intro}</p>
    ${body}
  </td></tr>
  <tr><td style="padding:24px 30px 30px;font-size:12px;line-height:1.6;color:#888">${esc(site.name)} · Questions? WhatsApp us on +${esc(site.whatsapp)}${REPLY_TO ? ` or reply to this email` : ""}.</td></tr>
</table></td></tr></table></body></html>`;
}
const orderBlock = (o: Order) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin-bottom:22px">${itemsTable(o)}${totals(o)}</table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.6;background:#f6f2fa">
    <tr><td style="padding:16px 18px">
      <strong>Order</strong> ${esc(orderRef(o))}<br>
      <strong>${isCollect(o) ? "Collection" : "Delivery"}</strong> ${esc(longDate(o.delivery_date))}<br>
      ${isCollect(o) ? `<strong>Collect at</strong> ${esc(outletLine(o))}<br>` : `<strong>To</strong> ${esc(o.name)}, ${esc(fullAddress(o))}<br>`}
      <strong>Mobile</strong> ${esc(o.phone)}
      ${o.flavour ? `<br><strong>Flavour</strong> ${esc(o.flavour)}` : ""}
      ${o.notes ? `<br><strong>Notes</strong> ${esc(o.notes)}` : ""}
    </td></tr></table>`;
const orderText = (o: Order) =>
  `Order ${orderRef(o)}\n\n${o.items.map((l) => `${l.qty} x ${lineName(l)}  ${money(l.price * l.qty)}`).join("\n")}\n${isCollect(o) ? "" : `Delivery ${o.delivery_fee ? money(o.delivery_fee) : "Free"}\n`}${o.discount ? `Discount -${money(o.discount)}\n` : ""}Total paid ${money(o.total)}\n\n${isCollect(o) ? `Collection ${longDate(o.delivery_date)}\nCollect at ${outletLine(o)}` : `Delivery ${longDate(o.delivery_date)}\nTo ${o.name}, ${fullAddress(o)}`}\nMobile ${o.phone}${o.flavour ? `\nFlavour ${o.flavour}` : ""}${o.notes ? `\nNotes ${o.notes}` : ""}`;

type Builder = (o: Order, siteUrl: string, by?: string) => Mail;
const simple = (subject: (o: Order) => string, heading: (o: Order) => string, intro: (o: Order) => string): Builder => (o) => ({
  subject: subject(o),
  html: layout(esc(heading(o)), `Hi ${first(o)}, ${esc(intro(o))}`, orderBlock(o)),
  text: `Hi ${o.name}, ${intro(o)}\n\n${orderText(o)}`,
});

export const MAIL: Record<string, Builder> = {
  // to the customer, once payment arrives
  received: simple(
    (o) => `Order ${orderRef(o)} received — ${site.name}`,
    () => "Thank you for your order",
    (o) => `your payment went through and your order is in. We will message you when we start on it and again when it is ${isCollect(o) ? "ready for collection" : "on its way"}.`,
  ),
  // to the shop, once payment arrives
  notify: (o, siteUrl) => ({
    subject: `New order ${orderRef(o)} · ${money(o.total)} · ${isCollect(o) ? "collect" : "deliver"} ${longDate(o.delivery_date)}`,
    html: layout(`New order ${esc(orderRef(o))}`, `${esc(o.name)} · ${esc(o.email)} · ${esc(o.phone)}<br><a href="${esc(siteUrl)}/store" style="color:#5b2d8e">Open the back office</a>`, orderBlock(o)),
    text: `New order ${orderRef(o)} from ${o.name} (${o.email}, ${o.phone})\n\n${orderText(o)}\n\nBack office: ${siteUrl}/store`,
  }),
  preparing: simple(
    (o) => `We’re preparing your order ${orderRef(o)}`,
    () => "We’re preparing your order",
    (o) => `our kitchen has started on your order for ${longDate(o.delivery_date)}.`,
  ),
  out_for_delivery: simple(
    (o) => (isCollect(o) ? `Your order ${orderRef(o)} is ready for collection` : `Your order ${orderRef(o)} is on its way`),
    (o) => (isCollect(o) ? "Ready for collection" : "Your order is on its way"),
    (o) => (isCollect(o) ? `your order is packed and ready for you to collect at ${outletLine(o)}.` : `your order has left our kitchen and is on its way to ${fullAddress(o)}.`),
  ),
  delivered: simple(
    (o) => (isCollect(o) ? `Collected: your order ${orderRef(o)}` : `Delivered: your order ${orderRef(o)}`),
    (o) => (isCollect(o) ? "Thank you for collecting" : "Your order has been delivered"),
    (o) => `your order has been ${isCollect(o) ? "collected" : "delivered"}. Thank you for choosing ${site.name}.`,
  ),
  delivered_notify: (o, _siteUrl, by) => ({
    subject: `${isCollect(o) ? "Collected" : "Delivered"}: ${orderRef(o)} · ${o.name}`,
    html: layout(`${esc(orderRef(o))} ${isCollect(o) ? "collected" : "delivered"}`, `Marked as ${isCollect(o) ? "collected" : "delivered"}${by ? ` by ${esc(by)}` : ""}.`, orderBlock(o)),
    text: `${orderRef(o)} was marked as ${isCollect(o) ? "collected" : "delivered"}.\n\n${orderText(o)}`,
  }),
  cancelled: simple(
    (o) => `Your order ${orderRef(o)} has been cancelled`,
    () => "Your order has been cancelled",
    () => "your order has been cancelled. If you paid, the refund goes back to the way you paid. WhatsApp us if you have any questions.",
  ),
};
export const CUSTOMER_MAILS = ["received", "preparing", "out_for_delivery", "delivered", "cancelled"];
export { NOTIFY };
