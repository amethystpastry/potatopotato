"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { mergeCatalogue, type PublicRow } from "./catalogue";
import { products as builtIn, type Product } from "./products";

interface Catalogue {
  products: Product[];
  bySlug: (slug: string) => Product | undefined;
}
const make = (products: Product[]): Catalogue => {
  const map = new Map(products.map((p) => [p.slug, p]));
  return { products, bySlug: (slug) => map.get(slug) };
};
const Ctx = createContext<Catalogue>(make(builtIn));

/**
 * Gives every client component the live catalogue. The layout passes only the owner's changes
 * (`rows`, usually a handful); they are laid over the built-in products here.
 */
export function CatalogueProvider({ rows, children }: { rows: PublicRow[]; children: ReactNode }) {
  const value = useMemo(() => make(mergeCatalogue(rows)), [rows]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useCatalogue = () => useContext(Ctx);
