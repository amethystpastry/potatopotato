"use client";

import { useCallback, useState } from "react";
import { site } from "@/data/site";
import type { Order, OrderStatus } from "@/lib/backoffice/types";
import { Sheet, useBO } from "./context";
import { Pill } from "./Dashboard";
import { When } from "./OrdersView";
import { addr, customerKey, customersOf, fmtDay, fmtTime, goLabel, isCollect, label, money, nextOf, prevOf, ref, wa, waText } from "./util";

const MAILED: Record<string, string> = {
  received: "Receipt",
  notify: "New-order alert to the shop",
  preparing: "Preparing email",
  out_for_delivery: "On its way / ready email",
  delivered: "Delivered / collected email",
  delivered_notify: "Done alert to the shop",
  cancelled: "Cancellation email",
};

/** Moves an order to another step (and, if asked, emails the customer about it). */
export function useMove() {
  const { call, putOrder, toast } = useBO();
  return useCallback(
    async (o: Order, status: OrderStatus, email: boolean) => {
      if (status === "cancelled" && !window.confirm(`Cancel ${ref(o)} for ${o.name}? Any refund is done separately in Stripe.`)) return;
      try {
        const r = await call<{ order: Order; emailed: boolean }>("move", { id: o.id, status, email });
        putOrder(r.order);
        toast(`${ref(o)} → ${label(status, r.order)}${r.emailed ? " · customer emailed" : ""}`);
      } catch (e) {
        toast(e instanceof Error ? e.message : "Something went wrong.", true);
      }
    },
    [call, putOrder, toast],
  );
}

export default function OrderSheet({ id }: { id: string }) {
  const { orders, mail, call, putOrder, toast, open, print } = useBO();
  const move = useMove();
  const o = orders.find((x) => x.id === id);
  const [mailIt, setMailIt] = useState(true);
  const [date, setDate] = useState(o?.delivery_date ?? "");
  const [busy, setBusy] = useState(false);
  if (!o) return null;

  const close = () => open(null);
  const to = nextOf(o.status);
  const back = prevOf(o.status);
  const collect = isCollect(o);
  const first = o.name.split(" ")[0];
  const canMail = mail && !!o.email;
  const customer = customersOf(orders).find((c) => c.key === customerKey(o));
  const manual = o.emails?.find((m) => m.kind === "manual");
  const times: [string, string | null][] = [
    [manual ? "Added by hand" : "Paid", o.paid_at],
    ["Preparing", o.preparing_at],
    [collect ? "Ready to collect" : "Out for delivery", o.out_for_delivery_at],
    [collect ? "Collected" : "Delivered", o.delivered_at],
  ];
  const mails = (o.emails ?? []).filter((m) => MAILED[m.kind]);
  const outlet = site.outlets.find((x) => x.name === o.outlet);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong.", true);
    }
    setBusy(false);
  };
  const go = (status: OrderStatus, email: boolean) => run(() => move(o, status, email));
  const saveDate = () =>
    run(async () => {
      putOrder((await call<{ order: Order }>("edit", { id: o.id, delivery_date: date })).order);
      toast("Date saved");
    });
  const saveNote = (text: string) => {
    if (text === (o.staff_notes ?? "")) return;
    run(async () => {
      putOrder((await call<{ order: Order }>("note", { id: o.id, staff_notes: text })).order);
      toast("Note saved");
    });
  };
  const resend = (kind: string) =>
    run(async () => {
      const r = await call<{ order: Order; emailed: boolean; error: string | null }>("resend", { id: o.id, kind });
      putOrder(r.order);
      toast(r.emailed ? "Email sent again" : r.error || "The email could not be sent.", !r.emailed);
    });

  return (
    <Sheet title={<>{ref(o)} <Pill o={o} /></>} onClose={close} actions={<button className="btn" type="button" onClick={() => print(o)}>Print</button>}>
      {o.status !== "cancelled" ? (
        <section className="sec actions">
          {to ? (
            <>
              {canMail && (
                <label className="check"><input type="checkbox" checked={mailIt} onChange={(e) => setMailIt(e.target.checked)} /> Email {first} about it</label>
              )}
              <button className="btn btn-primary btn-lg" type="button" disabled={busy} onClick={() => go(to, canMail && mailIt)}>{goLabel(to, o)} →</button>
            </>
          ) : (
            <p>{collect ? "Collected" : "Delivered"} · all done.</p>
          )}
          <div className="sublinks">
            {o.phone && <a className="link" href={`https://wa.me/${wa(o.phone)}?text=${encodeURIComponent(waText(o))}`} target="_blank" rel="noopener">WhatsApp {first} an update ↗</a>}
            {back && <button type="button" disabled={busy} onClick={() => go(back, false)}>← Back to {label(back, o)}</button>}
            {o.status !== "delivered" && <button type="button" className="danger" disabled={busy} onClick={() => go("cancelled", false)}>Cancel order</button>}
          </div>
        </section>
      ) : (
        <section className="sec actions">
          <p>This order was cancelled. Refund it in Stripe if you have not.</p>
          <div className="sublinks"><button type="button" disabled={busy} onClick={() => go("new", false)}>Restore to New</button></div>
        </section>
      )}

      <section className="sec">
        <h3>{collect ? "Self collection" : "Delivery"}</h3>
        <dl className="kv">
          <dt>Date</dt>
          <dd>{o.delivery_date ? <><When iso={o.delivery_date} /> · {fmtDay(o.delivery_date, { weekday: "long", year: "numeric" })}</> : <span className="when-none">Not set yet</span>}</dd>
          {collect ? (
            <><dt>Collect at</dt><dd>{outlet ? `${outlet.name} · ${outlet.address}, ${outlet.postal}` : "Outlet not chosen: confirm with the customer"}</dd></>
          ) : (
            <><dt>Address</dt><dd><a className="link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr(o))}`} target="_blank" rel="noopener">{addr(o)}</a></dd></>
          )}
          {o.flavour && <><dt>Flavour</dt><dd>{o.flavour}</dd></>}
        </dl>
        <div className="inline">
          <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Change the date" />
          <button className="btn" type="button" disabled={busy || !date || date === o.delivery_date} onClick={saveDate}>{o.delivery_date ? "Change date" : "Set date"}</button>
        </div>
        {o.notes && <p className="note">{o.notes}</p>}
      </section>

      <section className="sec">
        <h3>Items</h3>
        <div className="lines">
          {o.items.map((l, i) => (
            <div key={i}>
              <span>{l.qty} × {l.name}<small>{[l.label, l.message ? `Message: “${l.message}”` : ""].filter(Boolean).join(" · ")}</small></span>
              <span>{money(l.price * l.qty)}</span>
            </div>
          ))}
          <div className="minor"><span>Subtotal</span><span>{money(o.subtotal)}</span></div>
          {!collect && <div className="minor"><span>Delivery</span><span>{o.delivery_fee ? money(o.delivery_fee) : "Free"}</span></div>}
          {o.discount > 0 && <div className="minor"><span>{manual ? "Not charged" : "Discount"}</span><span>−{money(o.discount)}</span></div>}
          <div className="sum"><span>Paid</span><span>{money(o.total)}</span></div>
        </div>
        {o.payment_intent && <p><a className="link" href={`https://dashboard.stripe.com/payments/${encodeURIComponent(o.payment_intent)}`} target="_blank" rel="noopener">See payment in Stripe ↗</a></p>}
      </section>

      <section className="sec">
        <h3>Customer</h3>
        <dl className="kv">
          <dt>Name</dt><dd>{o.name}</dd>
          <dt>Mobile</dt>
          <dd>{o.phone ? <><a className="link" href={`tel:${o.phone.replace(/[^\d+]/g, "")}`}>{o.phone}</a> · <a className="link" href={`https://wa.me/${wa(o.phone)}`} target="_blank" rel="noopener">WhatsApp</a></> : "—"}</dd>
          <dt>Email</dt><dd>{o.email ? <a className="link" href={`mailto:${o.email}`}>{o.email}</a> : "—"}</dd>
          {customer && (
            <><dt>History</dt><dd><button className="link" type="button" onClick={() => open({ type: "customer", key: customer.key })}>{customer.count} order{customer.count === 1 ? "" : "s"} · {money(customer.spent)} →</button></dd></>
          )}
        </dl>
      </section>

      <section className="sec">
        <h3>Kitchen note <small>· staff only, saves when you click away</small></h3>
        <textarea className="field" defaultValue={o.staff_notes ?? ""} maxLength={2000} placeholder="e.g. box separately, call before delivery" onBlur={(e) => saveNote(e.target.value.trim())} />
      </section>

      <section className="sec">
        <h3>Timeline</h3>
        <ul className="timeline">
          {times.filter((t) => t[1]).map(([name, at]) => <li key={name}><b>{name}</b><span>{fmtTime(at)}{name === "Added by hand" && manual?.by ? ` · ${manual.by}` : ""}</span></li>)}
          {mails.map((m, i) => (
            <li key={i}>
              <b>{MAILED[m.kind]}</b>
              <span className={m.sent ? "" : "bad"}>{m.sent ? `Sent ${fmtTime(m.at)}` : `Not sent: ${m.error ?? "unknown reason"}`}</span>
            </li>
          ))}
        </ul>
        {canMail ? (
          <div className="sublinks">
            <button type="button" className="link" disabled={busy} onClick={() => resend(o.status === "new" ? "received" : o.status)}>
              Send the {o.status === "new" ? "receipt" : `“${label(o.status, o).toLowerCase()}” email`} again
            </button>
          </div>
        ) : (
          !mail && <p className="muted">Order emails are not switched on yet, so customers are told by WhatsApp. The link at the top writes the message for you.</p>
        )}
      </section>
    </Sheet>
  );
}

/** The order form that prints: one page for the kitchen or the driver. */
export function PrintForm({ order: o }: { order: Order }) {
  const collect = isCollect(o);
  const outlet = site.outlets.find((x) => x.name === o.outlet);
  return (
    <>
      <div className="pf-head">
        <div>
          <p className="pf-brand">{site.name} {site.chineseName}</p>
          <h1>{ref(o)}</h1>
        </div>
        <p className="pf-how">{collect ? `COLLECT${o.outlet ? ` · ${o.outlet.toUpperCase()}` : ""}` : "DELIVERY"}{o.status === "cancelled" ? " · CANCELLED" : ""}</p>
      </div>
      <dl className="pf-kv">
        <dt>{collect ? "Collection date" : "Delivery date"}</dt>
        <dd><strong>{o.delivery_date ? fmtDay(o.delivery_date, { weekday: "long", year: "numeric" }) : "To confirm"}</strong></dd>
        <dt>Customer</dt><dd>{o.name}</dd>
        <dt>Mobile</dt><dd>{o.phone || "—"}</dd>
        {collect ? <><dt>Collect at</dt><dd>{outlet ? `${outlet.name}, ${outlet.address}` : "To confirm"}</dd></> : <><dt>Address</dt><dd>{addr(o)}</dd></>}
        {o.flavour && <><dt>Flavour</dt><dd>{o.flavour}</dd></>}
      </dl>
      <table className="pf-items">
        <thead><tr><th></th><th>Qty</th><th style={{ textAlign: "left" }}>Item</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
        <tbody>
          {o.items.map((l, i) => (
            <tr key={i}>
              <td><span className="pf-box" /></td>
              <td className="pf-qty">{l.qty}</td>
              <td>{l.name}{l.label ? ` · ${l.label}` : ""}{l.message ? <><br />Message: “{l.message}”</> : null}</td>
              <td style={{ textAlign: "right" }}>{money(l.price * l.qty)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={3}>Subtotal</td><td style={{ textAlign: "right" }}>{money(o.subtotal)}</td></tr>
          {!collect && <tr><td colSpan={3}>Delivery</td><td style={{ textAlign: "right" }}>{o.delivery_fee ? money(o.delivery_fee) : "Free"}</td></tr>}
          {o.discount > 0 && <tr><td colSpan={3}>Discount</td><td style={{ textAlign: "right" }}>−{money(o.discount)}</td></tr>}
          <tr className="pf-sum"><td colSpan={3}>Paid</td><td style={{ textAlign: "right" }}>{money(o.total)}</td></tr>
        </tfoot>
      </table>
      {o.notes && <div className="pf-note"><h2>Customer’s note</h2><p>{o.notes}</p></div>}
      {o.staff_notes && <div className="pf-note"><h2>Kitchen note</h2><p>{o.staff_notes}</p></div>}
      <p className="pf-foot">Printed {fmtTime(new Date().toISOString())} · {site.name}</p>
    </>
  );
}
