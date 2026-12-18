// The shop's live catalogue = the built-in products in `./products` + what the owner changed or added
// in the back office (rows of public.products). Pure functions: used on the server and in the browser.
import { backdropStyles, collections, offSeason, products as builtIn, type Collection, type Product } from "./products";
import type { ProductRow } from "./backoffice/types";

/** What the shop pages need from a row. Nothing private: these travel to every visitor's browser. */
export type PublicRow = Omit<ProductRow, "updated_at" | "updated_by">;

const isCollection = (c: unknown): c is Collection => typeof c === "string" && c in collections;
const validVariants = (v: ProductRow["variants"]) =>
  Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x.id === "string" && typeof x.label === "string" && Number.isInteger(x.price) && x.price >= 0);

function overlay(base: Product, row: PublicRow): Product {
  return {
    ...base,
    name: row.name ?? base.name,
    nameZh: row.name_zh ?? undefined,
    description: row.description ?? base.description,
    descriptionZh: row.description_zh ?? undefined,
    image: row.image ?? base.image,
    // a new photo is an ordinary picture, not one of the cut-out cake images
    alpha: row.image && row.image !== base.image ? false : base.alpha,
    badge: row.badge === null ? base.badge : row.badge || undefined,
    group: row.group_id ?? base.group,
    variants: validVariants(row.variants) ? row.variants! : base.variants,
    featured: row.featured ?? base.featured,
    stock: row.stock,
    hidden: row.hidden || undefined,
    edited: true,
  };
}

function fromRow(row: PublicRow): Product | null {
  if (!row.name || !row.image || !isCollection(row.collection) || !validVariants(row.variants)) return null;
  const c = collections[row.collection];
  return {
    slug: row.slug,
    name: row.name,
    nameZh: row.name_zh ?? undefined,
    category: c.category,
    collection: row.collection,
    image: row.image,
    alpha: false,
    description: row.description ?? "",
    descriptionZh: row.description_zh ?? undefined,
    variants: row.variants!,
    backdrop: c.backdrop in backdropStyles ? c.backdrop : "ivory",
    badge: row.badge || undefined,
    group: row.group_id ?? undefined,
    featured: row.featured ?? undefined,
    allowMessage: c.category === "cakes",
    stock: row.stock,
    hidden: row.hidden || undefined,
    custom: true,
  };
}

/** Every product, including hidden ones (the back office list). */
export function mergeAll(rows: PublicRow[]): Product[] {
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const out = builtIn.map((p) => {
    const row = bySlug.get(p.slug);
    return row && !row.custom ? overlay(p, row) : p;
  });
  const known = new Set(builtIn.map((p) => p.slug));
  for (const r of rows) {
    if (known.has(r.slug)) continue;
    const p = fromRow(r);
    if (p && !offSeason.includes(p.collection)) out.push(p);
  }
  return out;
}

/** What shoppers see: everything that is not hidden. */
export const mergeCatalogue = (rows: PublicRow[]): Product[] => (rows.length ? mergeAll(rows).filter((p) => !p.hidden) : builtIn);

/** null / undefined: not counted, always available. */
export const soldOut = (p: Product) => p.stock === 0;
