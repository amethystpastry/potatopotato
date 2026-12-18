"use client";

import { soldOut } from "@/lib/catalogue";
import { sgDate } from "@/lib/backoffice/dates";
import type { Order } from "@/lib/backoffice/types";
import { useBO } from "./context";
import { addDays, fmtDay, isCollect, label, lineName, live, money, paidAt, ref, sgToday } from "./util";

export const Pill = ({ o }: { o: Order }) => <span className={`pill s-${o.status}`}>{label(o.status, o)}</span>;

export default function Dashboard({ onSignOut }: { onSignOut: () => void }) {
  const { orders, products, reload, toast, open } = useBO();
  const today = sgToday();
  const paid = orders.filter(live);
  const open_ = paid.filter((o) => o.status !== "delivered");
  const due = open_.filter((o) => o.delivery_date === today);
  const toStart = paid.filter((o) => o.status === "new");
  const noDate = open_.filter((o) => !o.delivery_date);
  const weekFrom = addDays(today, -6);
  const week = paid.filter((o) => sgDate(paidAt(o)) >= weekFrom);
  const month = paid.filter((o) => sgDate(paidAt(o)).slice(0, 7) === today.slice(0, 7));
  const sum = (l: Order[]) => l.reduce((n, o) => n + o.total, 0);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // what to bake and pack: the next 7 days, every item added up
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    const list = open_.filter((o) => o.delivery_date === d);
    if (!list.length) continue;
    const items = new Map<string, number>();
    for (const o of list) for (const l of o.items) items.set(lineName(l), (items.get(lineName(l)) ?? 0) + l.qty);
    const col = list.filter(isCollect).length;
    days.push(
      <div className="day" key={d}>
        <div className="day-head">
          <b>{i === 0 ? "Today" : i === 1 ? "Tomorrow" : fmtDay(d, { weekday: "long" })}</b>
          <small>{plural(list.length, "order")} · {list.length - col} delivery · {col} collect</small>
        </div>
        <ul>{[...items].sort((a, b) => b[1] - a[1]).map(([n, q]) => <li key={n}><span>{n}</span><span>{q}</span></li>)}</ul>
      </div>,
    );
  }

  const low = products.filter((p) => !p.hidden && typeof p.stock === "number" && p.stock <= 5).sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  const recent = orders.slice().sort((a, b) => paidAt(b).localeCompare(paidAt(a))).slice(0, 8);

  return (
    <>
      <header className="top">
        <h1>Dashboard</h1>
        <div className="top-act">
          <button className="btn" type="button" onClick={() => reload().then(() => toast("Up to date")).catch((e) => toast(e.message, true))}>Refresh</button>
          <button className="btn mobile-only" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </header>
      <div className="view">
        <div className="grid stats">
          <div className="stat"><span>Due today</span><strong>{due.length}</strong><small>{due.filter(isCollect).length} collection · {due.filter((o) => !isCollect(o)).length} delivery</small></div>
          <div className="stat"><span>New, not confirmed</span><strong>{toStart.length}</strong><small>{toStart.length ? <a className="link" href="#orders">Open orders →</a> : "All caught up"}</small></div>
          <div className="stat"><span>Sales, last 7 days</span><strong>{money(sum(week))}</strong><small>{plural(week.length, "order")}</small></div>
          <div className="stat"><span>Sales this month</span><strong>{money(sum(month))}</strong><small>{plural(month.length, "order")}</small></div>
        </div>
        <div className="grid two">
          <div className="grid">
            <section className="box">
              <h2>To bake and pack <small>next 7 days, not yet done</small></h2>
              {days.length ? days : <p className="empty">Nothing due in the next 7 days.</p>}
              {noDate.length > 0 && (
                <p className="empty"><span className="when-none">{plural(noDate.length, "order")} with no date yet.</span> Open {noDate.length === 1 ? "it" : "them"} in <a className="link" href="#orders">Orders</a> and set the date.</p>
              )}
            </section>
            {low.length > 0 && (
              <section className="box">
                <h2>Running low <small>5 or fewer left</small></h2>
                <div className="rows">
                  {low.map((p) => (
                    <button type="button" key={p.slug} onClick={() => open({ type: "product", slug: p.slug })}>
                      <div className="r-main"><b>{p.name}</b></div>
                      <div className="r-end">{soldOut(p) ? <span className="pill s-soldout">Sold out</span> : <span className="pill s-low">{p.stock} left</span>}</div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
          <section className="box">
            <h2>Latest orders <a className="link" href="#orders" style={{ fontSize: 13, fontWeight: 400 }}>See all</a></h2>
            <div className="rows">
              {recent.length ? (
                recent.map((o) => (
                  <button type="button" key={o.id} onClick={() => open({ type: "order", id: o.id })}>
                    <div className="r-main">
                      <b>{o.name}</b>
                      <small>{ref(o)} · {isCollect(o) ? "Collect" : "Deliver"} {o.delivery_date ? fmtDay(o.delivery_date) : "date to confirm"}</small>
                    </div>
                    <div className="r-end">{money(o.total)}<br /><Pill o={o} /></div>
                  </button>
                ))
              ) : (
                <p className="empty">No orders yet. They appear here as soon as a customer pays.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
