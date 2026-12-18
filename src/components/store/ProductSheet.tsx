"use client";
/* eslint-disable @next/next/no-img-element -- photo preview in a staff-only screen */

import { useState } from "react";
import { cnyGroups } from "@/data/cny2027";
import { productZh } from "@/data/productsZh";
import { collections, type Collection } from "@/lib/products";
import type { ProductRow } from "@/lib/backoffice/types";
import { Sheet, useBO } from "./context";
import { productState } from "./ProductsView";

interface VariantDraft {
  id: string;
  label: string;
  note: string;
  price: string; // dollars, as typed
}
const BADGES = ["Best seller", "New", "Premium", "Signature", "Limited"];

/** Shrinks a photo in the browser before it is sent, so uploads are quick and small. */
async function shrink(file: File): Promise<{ type: string; data: string }> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  let blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.86));
  if (!blob || blob.type !== "image/webp") blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.88));
  if (!blob) throw new Error("That photo could not be read. Try a JPG or PNG.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { type: blob.type, data: btoa(bin) };
}

export default function ProductSheet({ slug }: { slug: string | null }) {
  const { products, call, setRows, toast, open } = useBO();
  const p = slug ? products.find((x) => x.slug === slug) : undefined;
  const isNew = !slug;
  const [name, setName] = useState(p?.name ?? "");
  const [nameZh, setNameZh] = useState(p?.nameZh ?? (slug ? productZh[slug]?.name : "") ?? "");
  const [description, setDescription] = useState(p?.description ?? "");
  const [descriptionZh, setDescriptionZh] = useState(p?.descriptionZh ?? (slug ? productZh[slug]?.description : "") ?? "");
  const [collection, setCollection] = useState<Collection>(p?.collection ?? "cny");
  const [group, setGroup] = useState(p?.group ?? "");
  const [image, setImage] = useState(p?.image ?? "");
  const [badge, setBadge] = useState(p?.badge ?? "");
  const [variants, setVariants] = useState<VariantDraft[]>(
    p ? p.variants.map((v) => ({ id: v.id, label: v.label, note: v.note ?? "", price: (v.price / 100).toFixed(2) })) : [{ id: "", label: "", note: "", price: "" }],
  );
  const [counted, setCounted] = useState(typeof p?.stock === "number");
  const [stock, setStock] = useState(typeof p?.stock === "number" ? String(p.stock) : "");
  const [shown, setShown] = useState(!p?.hidden);
  const [featured, setFeatured] = useState(!!p?.featured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (slug && !p) return null;

  const close = () => open(null);
  const setVariant = (i: number, patch: Partial<VariantDraft>) => setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    guard(async () => {
      const r = await call<{ url: string }>("upload", await shrink(file));
      setImage(r.url);
    });
  };
  const save = () =>
    guard(async () => {
      const r = await call<{ rows: ProductRow[]; slug: string }>("product-save", {
        slug,
        product: {
          name, nameZh, description, descriptionZh, collection, group, image, badge, hidden: !shown, featured,
          stock: counted ? (stock.trim() === "" ? 0 : Number(stock)) : null,
          variants: variants.map((v) => ({ id: v.id, label: v.label, note: v.note, price: Math.round(Number(v.price) * 100) })),
        },
      });
      setRows(r.rows);
      toast(isNew ? "Product added to the shop" : "Saved. The shop shows it now.");
      close();
    });
  const reset = () => {
    const ask = p?.custom ? `Remove “${p.name}” from the shop for good?` : `Put “${p?.name}” back to how it was originally? Your changes to it (price, name, photo, stock) are dropped.`;
    if (!window.confirm(ask)) return;
    guard(async () => {
      setRows((await call<{ rows: ProductRow[] }>("product-reset", { slug })).rows);
      toast(p?.custom ? "Product removed" : "Back to the original");
      close();
    });
  };

  return (
    <Sheet title={isNew ? "Add a product" : <>{p!.name} {productState({ ...p!, hidden: !shown })}</>} onClose={close}>
      <div className="form">
        <section className="sec">
          <h3>Photo</h3>
          <div className="photo">
            {image ? <img src={image} alt="" /> : <div className="ph">No photo yet</div>}
            <div style={{ display: "grid", gap: 8 }}>
              <label className="btn" style={{ cursor: "pointer" }}>
                {image ? "Change photo" : "Upload photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files?.[0])} />
              </label>
              <small className="muted">A tall photo works best (4 wide by 5 high).</small>
            </div>
          </div>
        </section>

        <section className="sec">
          <h3>Name and description</h3>
          <label><span>Name</span><input className="field" value={name} maxLength={160} onChange={(e) => setName(e.target.value)} /></label>
          <label><span>Chinese name 中文名称</span><input className="field" value={nameZh} maxLength={160} onChange={(e) => setNameZh(e.target.value)} /></label>
          <label><span>Description</span><textarea className="field" value={description} maxLength={1200} onChange={(e) => setDescription(e.target.value)} /></label>
          <label><span>Chinese description 中文介绍</span><textarea className="field" value={descriptionZh} maxLength={1200} onChange={(e) => setDescriptionZh(e.target.value)} /></label>
          <div className="pair">
            <label>
              <span>Part of the shop</span>
              <select className="field" value={collection} disabled={!isNew && !p?.custom} onChange={(e) => setCollection(e.target.value as Collection)}>
                {(Object.keys(collections) as Collection[]).filter((c) => c !== "mooncake" || collection === c).map((c) => <option key={c} value={c}>{collections[c].label}</option>)}
              </select>
            </label>
            {collection === "cny" ? (
              <label>
                <span>CNY group</span>
                <select className="field" value={group} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">None</option>
                  {cnyGroups.map((g) => <option key={g.id} value={g.id}>{g.en} {g.zh}</option>)}
                </select>
              </label>
            ) : (
              <span />
            )}
          </div>
          <label>
            <span>Label on the photo</span>
            <select className="field" value={BADGES.includes(badge) || !badge ? badge : "__other"} onChange={(e) => setBadge(e.target.value === "__other" ? badge : e.target.value)}>
              <option value="">None</option>
              {BADGES.map((b) => <option key={b} value={b}>{b}</option>)}
              {badge && !BADGES.includes(badge) && <option value="__other">{badge}</option>}
            </select>
          </label>
        </section>

        <section className="sec">
          <h3>Price <small>· one line per size. One-size items have a single line.</small></h3>
          <div className="var-row var-head"><span>Size or pack</span><span className="v-note">Small print</span><span>Price S$</span><span /></div>
          {variants.map((v, i) => (
            <div className="var-row" key={i}>
              <input className="field" value={v.label} maxLength={60} placeholder={'e.g. ±350g, 6" round'} onChange={(e) => setVariant(i, { label: e.target.value })} aria-label="Size or pack" />
              <input className="field v-note" value={v.note} maxLength={60} placeholder="e.g. Serves 8 – 10" onChange={(e) => setVariant(i, { note: e.target.value })} aria-label="Small print" />
              <input className="field" value={v.price} inputMode="decimal" placeholder="0.00" style={{ textAlign: "right" }} onChange={(e) => setVariant(i, { price: e.target.value.replace(/[^\d.]/g, "") })} aria-label="Price in dollars" />
              <button className="icon-btn" type="button" disabled={variants.length === 1} onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))} aria-label="Remove this size">✕</button>
            </div>
          ))}
          <div className="sublinks"><button type="button" className="link" onClick={() => setVariants((vs) => [...vs, { id: "", label: "", note: "", price: "" }])}>+ Add another size</button></div>
        </section>

        <section className="sec">
          <h3>Stock and visibility</h3>
          <label className="check"><input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} /> Count stock for this product</label>
          {counted ? (
            <div className="inline">
              <input className="field" style={{ maxWidth: 120 }} type="number" min={0} value={stock} placeholder="0" onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))} aria-label="Units left" />
              <span className="muted">left. Each paid order takes its quantity off. At 0 the shop shows “Sold out”.</span>
            </div>
          ) : (
            <p className="muted">Not counted: always available to order (right for made-to-order cakes).</p>
          )}
          <label className="check"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Show in the shop</label>
          <label className="check"><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} /> Feature on the home page</label>
        </section>

        <p className="err" role="alert">{error}</p>
        <button className="btn btn-primary btn-lg" type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : isNew ? "Add to the shop" : "Save changes"}</button>
        {!isNew && (
          <div className="sublinks">
            {!p!.hidden && <a className="link" href={`/product/${p!.slug}`} target="_blank" rel="noopener">View in the shop ↗</a>}
            {p!.custom ? (
              <button type="button" className="danger" disabled={busy} onClick={reset}>Delete this product</button>
            ) : (
              p!.edited && <button type="button" disabled={busy} onClick={reset}>Put back the original</button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
