"use client";
/* eslint-disable @next/next/no-img-element -- small thumbnails in a staff-only screen */

import { useState } from "react";
import { soldOut } from "@/lib/catalogue";
import { collections, type Collection, type Product } from "@/lib/products";
import { useBO } from "./context";
import { money } from "./util";

export const productState = (p: Product) =>
  p.hidden ? <span className="pill s-hidden">Hidden</span> : soldOut(p) ? <span className="pill s-soldout">Sold out</span> : <span className="pill s-delivered">In shop</span>;

export default function ProductsView() {
  const { products, open } = useBO();
  const [q, setQ] = useState("");
  const [col, setCol] = useState<"all" | Collection>("all");
  const present = (Object.keys(collections) as Collection[]).filter((c) => products.some((p) => p.collection === c));
  const needle = q.trim().toLowerCase();
  const list = products.filter((p) => (col === "all" || p.collection === col) && (!needle || `${p.name} ${p.nameZh ?? ""} ${p.slug}`.toLowerCase().includes(needle)));

  return (
    <>
      <header className="top">
        <h1>Products</h1>
        <div className="top-act">
          <span className="muted hide-sm">{products.filter((p) => !p.hidden).length} in the shop</span>
          <button className="btn btn-primary" type="button" onClick={() => open({ type: "new-product" })}>Add product</button>
        </div>
      </header>
      <div className="view">
        <div className="filters">
          <input className="field" type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg" role="group" aria-label="Part of the shop">
            <button type="button" aria-pressed={col === "all"} onClick={() => setCol("all")}>All</button>
            {present.map((c) => <button key={c} type="button" aria-pressed={col === c} onClick={() => setCol(c)}>{collections[c].label}</button>)}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Product</th><th className="hide-sm">Part of the shop</th><th className="num">Price</th><th className="num">Stock</th><th className="hide-sm">Status</th></tr></thead>
            <tbody>
              {list.length ? (
                list.map((p) => (
                  <tr key={p.slug} onClick={() => open({ type: "product", slug: p.slug })}>
                    <td>
                      <div className="p-cell">
                        <img className="thumb" src={p.image} alt="" loading="lazy" />
                        <span>
                          {p.name} {p.custom ? <span className="tag edited">ADDED</span> : p.edited ? <span className="tag edited">EDITED</span> : null}
                          {p.variants.length > 1 && <small>{p.variants.length} sizes</small>}
                          {(p.hidden || soldOut(p)) && <small className="only-sm">{p.hidden ? "Hidden" : "Sold out"}</small>}
                        </span>
                      </div>
                    </td>
                    <td className="hide-sm">{collections[p.collection].label}</td>
                    <td className="num">{p.variants.length > 1 ? "from " : ""}{money(Math.min(...p.variants.map((v) => v.price)))}</td>
                    <td className="num">{typeof p.stock === "number" ? p.stock : <span className="muted">—</span>}</td>
                    <td className="hide-sm">{productState(p)}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={5} className="empty">No products match.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
