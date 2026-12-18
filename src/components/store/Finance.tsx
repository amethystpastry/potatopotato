"use client";

import { useState } from "react";
import { sgDate } from "@/lib/backoffice/dates";
import type { Order } from "@/lib/backoffice/types";
import { useBO } from "./context";
import { Pill } from "./Dashboard";
import { addDays, downloadCsv, fmtDay, isCollect, money, paidAt, ref, sgToday } from "./util";

type Preset = "month" | "last-month" | "7" | "30" | "year" | "all" | "custom";
const PRESETS: [Preset, string][] = [["month", "This month"], ["last-month", "Last month"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["year", "This year"], ["all", "All time"]];

function rangeOf(p: Preset, today: string, earliest: string): [string, string] {
  const monthStart = today.slice(0, 7) + "-01";
  if (p === "last-month") {
    const d = new Date(monthStart + "T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() - 1);
    return [d.toISOString().slice(0, 10), addDays(monthStart, -1)];
  }
  if (p === "7") return [addDays(today, -6), today];
  if (p === "30") return [addDays(today, -29), today];
  if (p === "year") return [today.slice(0, 4) + "-01-01", today];
  if (p === "all") return [earliest, today];
  return [monthStart, today];
}
const sum = (l: Order[]) => l.reduce((n, o) => n + o.total, 0);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const monthName = (key: string) => new Date(key + "-01T12:00:00Z").toLocaleDateString("en-SG", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Money in against orders actually handed over.
 * "Paid in" counts every payment received in the period; each of those orders is then in exactly one of
 * three places: delivered, still to deliver, or cancelled. So the three always add up to what was paid.
 */
export default function Finance() {
  const { orders, open } = useBO();
  const today = sgToday();
  const earliest = orders.reduce((d, o) => (sgDate(paidAt(o)) < d ? sgDate(paidAt(o)) : d), today);
  const [preset, setPreset] = useState<Preset>("month");
  const [custom, setCustom] = useState<[string, string]>([today.slice(0, 7) + "-01", today]);
  const [from, to] = preset === "custom" ? custom : rangeOf(preset, today, earliest);
  const within = (d: string | null | undefined) => !!d && d >= from && d <= to;

  // orders paid in the period, and where each one stands now
  const paidIn = orders.filter((o) => within(sgDate(paidAt(o))));
  const delivered = paidIn.filter((o) => o.status === "delivered");
  const cancelled = paidIn.filter((o) => o.status === "cancelled");
  const pending = paidIn.filter((o) => o.status !== "delivered" && o.status !== "cancelled").sort((a, b) => (a.delivery_date ?? "").localeCompare(b.delivery_date ?? ""));
  const kept = paidIn.filter((o) => o.status !== "cancelled");
  const total = sum(paidIn);
  const late = (o: Order) => !!o.delivery_date && o.delivery_date < today;

  // orders handed over in the period, whenever they were paid
  const doneIn = orders.filter((o) => o.status === "delivered" && within(o.delivered_at ? sgDate(o.delivered_at) : null));

  // day by day (month by month for long periods)
  const byMonth = (Date.parse(to) - Date.parse(from)) / 86400e3 > 62;
  const keyOf = (d: string) => (byMonth ? d.slice(0, 7) : d);
  const lines = new Map<string, { paidN: number; paid: number; doneN: number; done: number }>();
  const line = (k: string) => lines.get(k) ?? lines.set(k, { paidN: 0, paid: 0, doneN: 0, done: 0 }).get(k)!;
  for (const o of paidIn) {
    const l = line(keyOf(sgDate(paidAt(o))));
    l.paidN++;
    l.paid += o.total;
  }
  for (const o of doneIn) {
    const l = line(keyOf(sgDate(o.delivered_at!)));
    l.doneN++;
    l.done += o.total;
  }
  const table = [...lines].sort((a, b) => b[0].localeCompare(a[0]));

  const part = (l: Order[]) => ({ n: l.length, v: sum(l) });
  const split = [
    ["Online (paid by card / PayNow)", part(kept.filter((o) => o.source === "shop"))],
    ["Added by hand", part(kept.filter((o) => o.source === "manual"))],
    ["Delivery orders", part(kept.filter((o) => !isCollect(o)))],
    ["Self-collection orders", part(kept.filter(isCollect))],
  ] as const;
  const goods = kept.reduce((n, o) => n + o.subtotal, 0);
  const fees = kept.reduce((n, o) => n + o.delivery_fee, 0);
  const off = kept.reduce((n, o) => n + o.discount, 0);

  const exportCsv = () =>
    downloadCsv(`amethyst-finance-${from}-to-${to}.csv`, [
      ["Order", "Paid on", "Customer", "Source", "Status", "For date", "Delivered on", "Items subtotal", "Delivery fee", "Discount / not charged", "Paid"],
      ...paidIn
        .slice()
        .sort((a, b) => a.order_no - b.order_no)
        .map((o) => [
          ref(o), sgDate(paidAt(o)), o.name, o.source === "shop" ? "Online" : "By hand",
          o.status === "delivered" ? "Delivered" : o.status === "cancelled" ? "Cancelled" : "Not delivered yet",
          o.delivery_date ?? "", o.delivered_at ? sgDate(o.delivered_at) : "",
          (o.subtotal / 100).toFixed(2), (o.delivery_fee / 100).toFixed(2), (o.discount / 100).toFixed(2), (o.total / 100).toFixed(2),
        ]),
    ]);

  const list = (rows: Order[], empty: string, extra?: (o: Order) => React.ReactNode) =>
    rows.length ? (
      <div className="rows">
        {rows.map((o) => (
          <button type="button" key={o.id} onClick={() => open({ type: "order", id: o.id })}>
            <div className="r-main">
              <b>{ref(o)} · {o.name}</b>
              <small>
                Paid {fmtDay(sgDate(paidAt(o)))} · {isCollect(o) ? "Collect" : "Deliver"} {o.delivery_date ? fmtDay(o.delivery_date) : "date to confirm"}
                {extra?.(o)}
              </small>
            </div>
            <div className="r-end">{money(o.total)}<br /><Pill o={o} /></div>
          </button>
        ))}
      </div>
    ) : (
      <p className="empty">{empty}</p>
    );

  return (
    <>
      <header className="top">
        <h1>Finance</h1>
        <div className="top-act"><button className="btn" type="button" onClick={exportCsv} disabled={!paidIn.length}>Export</button></div>
      </header>
      <div className="view">
        <div className="filters">
          <div className="seg" role="group" aria-label="Period">
            {PRESETS.map(([p, name]) => <button key={p} type="button" aria-pressed={preset === p} onClick={() => setPreset(p)}>{name}</button>)}
          </div>
          <div className="range">
            <input className="field" type="date" aria-label="From" value={from} max={to} onChange={(e) => { if (e.target.value) { setCustom([e.target.value, to]); setPreset("custom"); } }} />
            <span className="muted">to</span>
            <input className="field" type="date" aria-label="To" value={to} min={from} max={today} onChange={(e) => { if (e.target.value) { setCustom([from, e.target.value]); setPreset("custom"); } }} />
          </div>
        </div>

        <div className="grid stats">
          <div className="stat"><span>Paid in</span><strong>{money(total)}</strong><small>{plural(paidIn.length, "order")} paid {from === to ? `on ${fmtDay(from)}` : `${fmtDay(from, { weekday: undefined })} – ${fmtDay(to, { weekday: undefined })}`}</small></div>
          <div className="stat fin-done"><span>Delivered</span><strong>{money(sum(delivered))}</strong><small>{plural(delivered.length, "order")} · {pct(sum(delivered), total)}% of what was paid</small></div>
          <div className="stat fin-open"><span>Paid, not delivered yet</span><strong>{money(sum(pending))}</strong><small>{plural(pending.length, "order")}{pending.some(late) ? ` · ${pending.filter(late).length} past the date` : ""}</small></div>
          <div className="stat fin-cancel"><span>Cancelled</span><strong>{money(sum(cancelled))}</strong><small>{plural(cancelled.length, "order")}{cancelled.length ? " · refund in Stripe" : ""}</small></div>
        </div>

        <section className="box fin-split">
          <h2>Where the money stands <small>of everything paid in this period</small></h2>
          {total > 0 ? (
            <div className="fin-pad">
              <div className="split" role="img" aria-label={`Delivered ${money(sum(delivered))}, not delivered yet ${money(sum(pending))}, cancelled ${money(sum(cancelled))}`}>
                {sum(delivered) > 0 && <i className="b-done" style={{ flexGrow: sum(delivered) }} />}
                {sum(pending) > 0 && <i className="b-open" style={{ flexGrow: sum(pending) }} />}
                {sum(cancelled) > 0 && <i className="b-cancel" style={{ flexGrow: sum(cancelled) }} />}
              </div>
              <ul className="legend">
                <li><i className="b-done" />Delivered or collected<b>{money(sum(delivered))}</b><span>{pct(sum(delivered), total)}%</span></li>
                <li><i className="b-open" />Paid, still to deliver<b>{money(sum(pending))}</b><span>{pct(sum(pending), total)}%</span></li>
                <li><i className="b-cancel" />Cancelled<b>{money(sum(cancelled))}</b><span>{pct(sum(cancelled), total)}%</span></li>
                <li className="tot">Paid in<b>{money(total)}</b><span>100%</span></li>
              </ul>
            </div>
          ) : (
            <p className="empty">No payments in this period.</p>
          )}
        </section>

        <div className="grid two fin-two">
          <div className="grid">
            <section className="box">
              <h2>{byMonth ? "Month by month" : "Day by day"} <small>paid in on the day it was paid, delivered on the day it was handed over</small></h2>
              {table.length ? (
                <div className="table-wrap flat">
                  <table>
                    <thead><tr><th>{byMonth ? "Month" : "Day"}</th><th className="num hide-sm">Paid orders</th><th className="num">Paid in</th><th className="num hide-sm">Delivered orders</th><th className="num">Delivered</th></tr></thead>
                    <tbody>
                      {table.map(([k, l]) => (
                        <tr key={k} className="static">
                          <td>{byMonth ? monthName(k) : fmtDay(k)}</td>
                          <td className="num hide-sm">{l.paidN || ""}</td>
                          <td className="num">{l.paid ? money(l.paid) : <span className="muted">—</span>}</td>
                          <td className="num hide-sm">{l.doneN || ""}</td>
                          <td className="num">{l.done ? money(l.done) : <span className="muted">—</span>}</td>
                        </tr>
                      ))}
                      <tr className="static total">
                        <td>Total</td>
                        <td className="num hide-sm">{paidIn.length}</td>
                        <td className="num">{money(total)}</td>
                        <td className="num hide-sm">{doneIn.length}</td>
                        <td className="num">{money(sum(doneIn))}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty">Nothing paid or delivered in this period.</p>
              )}
            </section>
            <section className="box">
              <h2>Sales breakdown <small>not counting cancelled orders</small></h2>
              <div className="fin-pad">
                <dl className="kv fin-kv">
                  <dt>Cakes and pastries</dt><dd>{money(goods)}</dd>
                  <dt>Delivery fees</dt><dd>{money(fees)}</dd>
                  {off > 0 && <><dt>Discounts / not charged</dt><dd>− {money(off)}</dd></>}
                  <dt className="tot">Sales</dt><dd className="tot">{money(sum(kept))}</dd>
                </dl>
                <dl className="kv fin-kv">
                  {split.map(([name, p]) => <div key={name} style={{ display: "contents" }}><dt>{name} <span className="muted">· {p.n}</span></dt><dd>{money(p.v)}</dd></div>)}
                </dl>
              </div>
            </section>
          </div>
          <div className="grid">
            <section className="box">
              <h2>Paid, not delivered yet <small>{money(sum(pending))}</small></h2>
              {list(pending, "Everything paid in this period has been delivered.", (o) => (late(o) ? <span className="late"> · past its date, mark it delivered if it is done</span> : null))}
            </section>
            {cancelled.length > 0 && (
              <section className="box">
                <h2>Cancelled <small>{money(sum(cancelled))}</small></h2>
                {list(cancelled, "")}
                <p className="fin-note">Cancelling here does not send the money back. Refund the payment in Stripe, then it is settled.</p>
              </section>
            )}
          </div>
        </div>
        <p className="fin-foot">Amounts are what customers paid, before Stripe’s fees. An order counts as delivered once it is marked Delivered or Collected.</p>
      </div>
    </>
  );
}
