"use client";

import { useState } from "react";
import type { Order, OrderStatus } from "@/lib/backoffice/types";
import { useBO } from "./context";
import { Pill } from "./Dashboard";
import { useMove } from "./OrderSheet";
import { STEPS, addDays, addr, dayKey, daysAway, downloadCsv, fmtDay, fmtTime, goLabel, goShort, isCollect, itemsShort, label, lineName, money, nextOf, paidAt, ref, sgToday } from "./util";

export const When = ({ iso }: { iso: string | null }) => {
  if (!iso) return <span className="when-none">Date to confirm</span>;
  const d = daysAway(iso);
  if (d === 0) return <span className="when-today">Today</span>;
  if (d === 1) return <span className="when-soon">Tomorrow</span>;
  return <>{fmtDay(iso)}</>;
};
const How = ({ o }: { o: Order }) => (isCollect(o) ? <span className="tag collect">COLLECT{o.outlet ? ` · ${o.outlet.toUpperCase()}` : ""}</span> : <span className="tag">DELIVERY</span>);

const COLUMN: Record<string, string> = { new: "New", preparing: "Preparing", out_for_delivery: "Out / Ready", delivered: "Done" };
const FILTERS: [string, string][] = [["all", "All"], ["new", "New"], ["preparing", "Preparing"], ["out_for_delivery", "Out / Ready"], ["delivered", "Done"], ["cancelled", "Cancelled"]];
const VIEW_KEY = "amethyst-store-orders-view";

export default function OrdersView() {
  const { orders, reload, toast, open } = useBO();
  const move = useMove();
  const [mode, setMode] = useState<"board" | "list">(() => (localStorage.getItem(VIEW_KEY) === "list" ? "list" : "board"));
  const [col, setCol] = useState<OrderStatus>("new");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const pickMode = (m: "board" | "list") => {
    setMode(m);
    localStorage.setItem(VIEW_KEY, m);
  };

  const exportCsv = () =>
    downloadCsv(`amethyst-orders-${sgToday()}.csv`, [
      ["Order", "Status", "Paid at", "For date", "How", "Outlet", "Name", "Mobile", "Email", "Address", "Items", "Flavour", "Customer notes", "Subtotal", "Delivery", "Discount", "Total"],
      ...orders.map((o) => [
        ref(o), label(o.status, o), fmtTime(paidAt(o)), o.delivery_date, isCollect(o) ? "Collection" : "Delivery", o.outlet, o.name, o.phone, o.email,
        isCollect(o) ? "" : addr(o), o.items.map((l) => `${l.qty} x ${lineName(l)}${l.message ? ` ("${l.message}")` : ""}`).join("; "), o.flavour, o.notes,
        (o.subtotal / 100).toFixed(2), (o.delivery_fee / 100).toFixed(2), (o.discount / 100).toFixed(2), (o.total / 100).toFixed(2),
      ]),
    ]);

  const card = (o: Order) => {
    const to = nextOf(o.status);
    return (
      <article className="oc" key={o.id} onClick={() => open({ type: "order", id: o.id })}>
        <div className="oc-head"><span className="oc-ref">{ref(o)}</span><span className="oc-date"><When iso={o.delivery_date} /></span></div>
        <div className="oc-name"><span>{o.name}</span><How o={o} /></div>
        <div className="oc-items">{itemsShort(o)}</div>
        <div className="oc-foot">
          <strong>{money(o.total)}</strong>
          {to && (
            <button className="btn btn-primary oc-go" type="button" title={goLabel(to, o)} onClick={(e) => { e.stopPropagation(); move(o, to, false); }}>
              {goShort(to, o)} →
            </button>
          )}
        </div>
      </article>
    );
  };

  const since = addDays(sgToday(), -14);
  const cols = STEPS.map((s) => {
    let list = orders.filter((o) => o.status === s).sort((a, b) => dayKey(a).localeCompare(dayKey(b)) || a.order_no - b.order_no);
    let more = 0;
    if (s === "delivered") {
      const all = list.filter((o) => dayKey(o) >= since || !o.delivery_date).reverse();
      more = list.length - all.length;
      list = all;
    }
    return { s, name: COLUMN[s], list, more };
  });

  const needle = q.trim().toLowerCase();
  const match = (o: Order) => !needle || [o.name, o.email, o.phone, ref(o), String(o.order_no), o.postal].some((v) => String(v ?? "").toLowerCase().includes(needle));
  const listed = orders.filter((o) => (status === "all" || o.status === status) && match(o)).sort((a, b) => dayKey(b).localeCompare(dayKey(a)) || b.order_no - a.order_no);

  return (
    <>
      <header className="top">
        <h1>Orders</h1>
        <div className="top-act">
          <div className="seg" role="group" aria-label="Show orders as">
            <button type="button" aria-pressed={mode === "board"} onClick={() => pickMode("board")}>Board</button>
            <button type="button" aria-pressed={mode === "list"} onClick={() => pickMode("list")}>List</button>
          </div>
          <button className="btn hide-sm" type="button" onClick={exportCsv}>Export</button>
          <button className="btn" type="button" onClick={() => reload().then(() => toast("Up to date")).catch((e) => toast(e.message, true))}>Refresh</button>
          <button className="btn btn-primary" type="button" onClick={() => open({ type: "add-order" })}>Add order</button>
        </div>
      </header>
      <div className="view">
        {mode === "board" ? (
          <>
            <div className="board-tabs-wrap">
              <div className="seg" role="group" aria-label="Column">
                {cols.map((c) => <button key={c.s} type="button" aria-pressed={col === c.s} onClick={() => setCol(c.s)}>{c.name} · {c.list.length}</button>)}
              </div>
            </div>
            <div className="board">
              {cols.map((c) => (
                <section className={`col${col === c.s ? " is-shown" : ""}`} key={c.s}>
                  <h3>{c.name} <span>{c.list.length}</span></h3>
                  {c.list.length ? c.list.map(card) : <p className="board-more">Nothing here.</p>}
                  {c.more > 0 && <p className="board-more">Older ones are in the List view.</p>}
                </section>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="filters">
              <input className="field" type="search" placeholder="Search name, mobile, email or AM number" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="seg" role="group" aria-label="Status">
                {FILTERS.map(([k, n]) => <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>{n}</button>)}
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Order</th><th>For</th><th>Customer</th><th className="hide-sm">Items</th><th className="num">Total</th><th>Status</th></tr></thead>
                <tbody>
                  {listed.length ? (
                    listed.map((o) => (
                      <tr key={o.id} onClick={() => open({ type: "order", id: o.id })}>
                        <td className="nowrap"><b>{ref(o)}</b><small>{fmtTime(paidAt(o))}</small></td>
                        <td className="nowrap"><When iso={o.delivery_date} /><small>{isCollect(o) ? `Collect${o.outlet ? ` · ${o.outlet}` : ""}` : "Delivery"}</small></td>
                        <td>{o.name}<small>{o.phone}</small></td>
                        <td className="hide-sm">{itemsShort(o)}</td>
                        <td className="num">{money(o.total)}</td>
                        <td><Pill o={o} /></td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan={6} className="empty">{orders.length ? "No orders match." : "No orders yet. They appear here as soon as a customer pays."}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
