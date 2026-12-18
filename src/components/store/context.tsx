"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { Product } from "@/lib/products";
import type { Order, ProductRow } from "@/lib/backoffice/types";

export type SheetState =
  | { type: "order"; id: string }
  | { type: "customer"; key: string }
  | { type: "add-order" }
  | { type: "product"; slug: string }
  | { type: "new-product" }
  | null;

export interface BackOfficeState {
  orders: Order[];
  rows: ProductRow[];
  /** Every product, hidden ones included: the built-in catalogue with the owner's changes laid over it. */
  products: Product[];
  mail: boolean;
  email: string;
  call: <T = Record<string, unknown>>(action: string, data?: Record<string, unknown>) => Promise<T>;
  putOrder: (o: Order) => void;
  setRows: (rows: ProductRow[]) => void;
  reload: () => Promise<void>;
  toast: (text: string, bad?: boolean) => void;
  open: (sheet: SheetState) => void;
  print: (o: Order) => void;
}
export const BackOfficeContext = createContext<BackOfficeState | null>(null);
export const useBO = () => {
  const v = useContext(BackOfficeContext);
  if (!v) throw new Error("useBO outside the back office");
  return v;
};

/** The panel that slides in from the right for one order, product or customer. */
export function Sheet({ title, onClose, actions, children }: { title: ReactNode; onClose: () => void; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="sheet">
      <div className="sheet-bg" onClick={onClose} />
      <section className="sheet-panel" role="dialog" aria-modal="true">
        <header className="sheet-head">
          <h2>{title}</h2>
          {actions}
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}
