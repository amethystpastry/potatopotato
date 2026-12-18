"use client";

import { useState } from "react";
import { site } from "@/data/site";
import type { Order } from "@/lib/backoffice/types";
import { Sheet, useBO } from "./context";
import { money, sgToday } from "./util";

interface Line {
  slug: string;
  variant: string;
  qty: number;
  message: string;
}

/** An order taken outside the shop (phone, WhatsApp, walk-in). No Stripe payment and no emails. */
export default function AddOrder() {
  const { products, call, putOrder, toast, open, reload } = useBO();
  const [how, setHow] = useState("delivery");
  const [lines, setLines] = useState<Line[]>([]);
  const [find, setFind] = useState("");
  const [paid, setPaid] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const collect = how !== "delivery";
  const priced = lines.map((l) => {
    const p = products.find((x) => x.slug === l.slug);
    const v = p?.variants.find((x) => x.id === l.variant);
    return { l, p, v };
  });
  const subtotal = priced.reduce((n, x) => n + (x.v?.price ?? 0) * x.l.qty, 0);
  const fee = collect || subtotal >= site.freeDeliveryFrom ? 0 : site.deliveryFee;
  const needle = find.trim().toLowerCase();
  const found = needle ? products.filter((p) => !p.hidden && `${p.name} ${p.nameZh ?? ""}`.toLowerCase().includes(needle)).slice(0, 30) : [];
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    setError("");
    try {
      const r = await call<{ order: Order }>("create", {
        order: {
          name: text("name"), phone: text("phone"), email: text("email"), how, address: text("address"), postal: text("postal"),
          delivery_date: text("delivery_date"), flavour: text("flavour"), notes: text("notes"), status: text("status"),
          paid: paid.trim() === "" ? null : Math.round(Number(paid) * 100),
          items: lines.map((l) => ({ slug: l.slug, variant: l.variant, qty: l.qty, message: l.message })),
        },
      });
      putOrder(r.order);
      toast(`Order AM-${r.order.order_no} added`);
      open({ type: "order", id: r.order.id });
      reload().catch(() => {}); // stock may have changed
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  return (
    <Sheet title="Add an order" onClose={() => open(null)}>
      <form className="form" onSubmit={submit}>
        <p className="muted">For orders taken by phone, WhatsApp or at the counter. Nothing is charged and no email is sent.</p>

        <section className="sec">
          <h3>Customer</h3>
          <label><span>Name</span><input className="field" name="name" required maxLength={120} /></label>
          <div className="pair">
            <label><span>Mobile</span><input className="field" name="phone" inputMode="tel" required maxLength={40} /></label>
            <label><span>Email (optional)</span><input className="field" name="email" type="email" maxLength={200} /></label>
          </div>
        </section>

        <section className="sec">
          <h3>Delivery or collection</h3>
          <div className="radios">
            <label className="check"><input type="radio" name="how" checked={how === "delivery"} onChange={() => setHow("delivery")} /> Delivery</label>
            {site.outlets.map((o) => (
              <label className="check" key={o.name}><input type="radio" name="how" checked={how === o.name} onChange={() => setHow(o.name)} /> Collect at {o.name}</label>
            ))}
          </div>
          {!collect && (
            <div className="pair">
              <label><span>Address and unit</span><input className="field" name="address" maxLength={400} /></label>
              <label><span>Postal code</span><input className="field" name="postal" inputMode="numeric" maxLength={6} /></label>
            </div>
          )}
          <div className="pair">
            <label><span>{collect ? "Collection date" : "Delivery date"}</span><input className="field" name="delivery_date" type="date" defaultValue={sgToday()} required /></label>
            <label><span>Cake flavour (optional)</span><input className="field" name="flavour" maxLength={80} /></label>
          </div>
          <label><span>Customer’s note (optional)</span><input className="field" name="notes" maxLength={1000} /></label>
        </section>

        <section className="sec">
          <h3>Items</h3>
          {priced.map(({ l, p, v }, i) => (
            <div key={i} style={{ display: "grid", gap: 6 }}>
              <div className="item-row">
                <span>
                  {p?.name ?? l.slug}
                  <small>{v ? `${v.label} · ${money(v.price)} each` : ""}</small>
                </span>
                <input className="field" type="number" min={1} max={500} value={l.qty} onChange={(e) => setLine(i, { qty: Math.max(1, Math.round(Number(e.target.value) || 1)) })} aria-label="Quantity" />
                <button className="icon-btn" type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
              </div>
              {p && p.variants.length > 1 && (
                <select className="field" value={l.variant} onChange={(e) => setLine(i, { variant: e.target.value })} aria-label="Size">
                  {p.variants.map((x) => <option key={x.id} value={x.id}>{x.label} · {money(x.price)}</option>)}
                </select>
              )}
              {p?.allowMessage && <input className="field" placeholder="Message on cake (optional)" maxLength={60} value={l.message} onChange={(e) => setLine(i, { message: e.target.value })} />}
            </div>
          ))}
          <input className="field" type="search" placeholder="Type to find a cake or pastry to add" value={find} onChange={(e) => setFind(e.target.value)} />
          {found.length > 0 && (
            <div className="picker">
              {found.map((p) => (
                <button type="button" key={p.slug} onClick={() => { setLines((ls) => [...ls, { slug: p.slug, variant: p.variants[0].id, qty: 1, message: "" }]); setFind(""); }}>
                  <span>{p.name}</span>
                  <span className="muted">{p.variants.length > 1 ? "from " : ""}{money(Math.min(...p.variants.map((x) => x.price)))}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="sec">
          <h3>Payment and status</h3>
          <div className="lines">
            <div className="minor"><span>Subtotal</span><span>{money(subtotal)}</span></div>
            {!collect && <div className="minor"><span>Delivery</span><span>{fee ? money(fee) : "Free"}</span></div>}
            <div className="sum"><span>Total</span><span>{money(subtotal + fee)}</span></div>
          </div>
          <div className="pair">
            <label><span>Amount paid (S$). Empty = the full total</span><input className="field" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value.replace(/[^\d.]/g, ""))} placeholder={((subtotal + fee) / 100).toFixed(2)} /></label>
            <label>
              <span>Put it under</span>
              <select className="field" name="status" defaultValue="new">
                <option value="new">New</option>
                <option value="preparing">Preparing</option>
                <option value="out_for_delivery">Out / Ready</option>
                <option value="delivered">Done</option>
              </select>
            </label>
          </div>
        </section>

        <p className="err" role="alert">{error}</p>
        <button className="btn btn-primary btn-lg" type="submit" disabled={busy || lines.length === 0}>{busy ? "Saving…" : "Add order"}</button>
      </form>
    </Sheet>
  );
}
