"use client";

import { useState } from "react";
import { Sheet, useBO } from "./context";
import { Pill } from "./Dashboard";
import { customersOf, downloadCsv, fmtDay, fmtTime, isCollect, itemsShort, money, ref, sgToday, wa } from "./util";

export default function CustomersView() {
  const { orders, open } = useBO();
  const [q, setQ] = useState("");
  const all = customersOf(orders);
  const needle = q.trim().toLowerCase();
  const list = all.filter((c) => !needle || [c.name, c.email, c.phone].some((v) => v.toLowerCase().includes(needle)));
  const exportCsv = () =>
    downloadCsv(`amethyst-customers-${sgToday()}.csv`, [
      ["Name", "Mobile", "Email", "Orders", "Spent", "Last order"],
      ...all.map((c) => [c.name, c.phone, c.email, c.count, (c.spent / 100).toFixed(2), fmtTime(c.last)]),
    ]);
  return (
    <>
      <header className="top">
        <h1>Customers</h1>
        <div className="top-act"><button className="btn hide-sm" type="button" onClick={exportCsv}>Export</button></div>
      </header>
      <div className="view">
        <div className="filters"><input className="field" type="search" placeholder="Search name, mobile or email" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th className="hide-sm">Mobile</th><th className="num">Orders</th><th className="num">Spent</th><th className="hide-sm">Last order</th></tr></thead>
            <tbody>
              {list.length ? (
                list.map((c) => (
                  <tr key={c.key} onClick={() => open({ type: "customer", key: c.key })}>
                    <td><b>{c.name}</b><small>{c.email}</small></td>
                    <td className="hide-sm nowrap">{c.phone}</td>
                    <td className="num">{c.count}</td>
                    <td className="num">{money(c.spent)}</td>
                    <td className="hide-sm nowrap">{fmtTime(c.last)}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={5} className="empty">{orders.length ? "No customers match." : "Customers appear here after their first order."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function CustomerSheet({ customerKey }: { customerKey: string }) {
  const { orders, open } = useBO();
  const c = customersOf(orders).find((x) => x.key === customerKey);
  if (!c) return null;
  return (
    <Sheet title={c.name} onClose={() => open(null)}>
      <section className="sec">
        <h3>Contact</h3>
        <dl className="kv">
          <dt>Mobile</dt>
          <dd>{c.phone ? <><a className="link" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a> · <a className="link" href={`https://wa.me/${wa(c.phone)}`} target="_blank" rel="noopener">WhatsApp</a></> : "—"}</dd>
          <dt>Email</dt><dd>{c.email ? <a className="link" href={`mailto:${c.email}`}>{c.email}</a> : "—"}</dd>
          <dt>Orders</dt><dd>{c.count} · {money(c.spent)} spent</dd>
          {c.addresses.length > 0 && <><dt>Delivers to</dt><dd>{c.addresses.map((a) => <div key={a}>{a}</div>)}</dd></>}
        </dl>
      </section>
      <section className="box">
        <h2>Orders</h2>
        <div className="rows">
          {c.orders.slice().sort((a, b) => b.order_no - a.order_no).map((o) => (
            <button type="button" key={o.id} onClick={() => open({ type: "order", id: o.id })}>
              <div className="r-main">
                <b>{ref(o)} · {isCollect(o) ? "Collect" : "Deliver"} {o.delivery_date ? fmtDay(o.delivery_date) : "date to confirm"}</b>
                <small>{itemsShort(o)}</small>
              </div>
              <div className="r-end">{money(o.total)}<br /><Pill o={o} /></div>
            </button>
          ))}
        </div>
      </section>
    </Sheet>
  );
}
