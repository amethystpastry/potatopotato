"use client";

/* The Amethyst back office (/store). Staff sign in with their Supabase login; every request goes through
   /api/store. Four sections, picked in the sidebar (a tab bar on phones):
     Dashboard  what is due today, what to bake in the next days, sales, low stock
     Orders     the board (New → Preparing → Out / Ready → Done) or a searchable list
     Products   every item in the shop: names, prices, photo, stock, shown or hidden; add new ones
     Customers  everyone who has ordered, worked out from the orders
     Finance    money paid in against orders actually delivered */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutDashboard, Package, ShoppingBag, Users, Wallet } from "lucide-react";
import { mergeAll } from "@/lib/catalogue";
import { useHydrated } from "@/lib/useHydrated";
import type { Order, ProductRow, Session } from "@/lib/backoffice/types";
import { BackOfficeContext, type BackOfficeState, type SheetState } from "./context";
import Dashboard from "./Dashboard";
import OrdersView from "./OrdersView";
import OrderSheet, { PrintForm } from "./OrderSheet";
import AddOrder from "./AddOrder";
import ProductsView from "./ProductsView";
import ProductSheet from "./ProductSheet";
import CustomersView, { CustomerSheet } from "./CustomersView";
import Finance from "./Finance";

const KEY = "amethyst-store-session";
const VIEWS = { dashboard: "Dashboard", orders: "Orders", products: "Products", customers: "Customers", finance: "Finance" } as const;
type View = keyof typeof VIEWS;
const ICONS = { dashboard: LayoutDashboard, orders: ShoppingBag, products: Package, customers: Users, finance: Wallet };

function readSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
const viewFromHash = (): View => {
  const h = window.location.hash.slice(1) as View;
  return h in VIEWS ? h : "dashboard";
};

export default function BackOffice() {
  // nothing is drawn until the browser has taken over, so the saved login can be read straight away
  return <div className="bo-root">{useHydrated() ? <App /> : <div className="bo" />}</div>;
}

function App() {
  const [session, setSession] = useState<Session | null>(readSession);
  const sessionRef = useRef(session);
  const [status, setStatus] = useState<{ mode: string; mail: boolean } | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [mail, setMail] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>(viewFromHash);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [printing, setPrinting] = useState<Order | null>(null);
  const [toastState, setToast] = useState<{ text: string; bad: boolean; on: boolean }>({ text: "", bad: false, on: false });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const keep = useCallback((s: Session | null) => {
    sessionRef.current = s;
    setSession(s);
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode */
    }
  }, []);

  const toast = useCallback((text: string, bad = false) => {
    setToast({ text, bad, on: true });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, on: false })), 3400);
  }, []);

  const call = useCallback(
    async function call<T = Record<string, unknown>>(action: string, data: Record<string, unknown> = {}, retry = true): Promise<T> {
      const s = sessionRef.current;
      const post = (body: unknown, token?: string) =>
        fetch("/api/store", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify(body),
        });
      const r = await post({ action, ...data }, s?.access_token);
      const out = await r.json().catch(() => ({}));
      if (r.status === 401 && retry && s?.refresh_token && action !== "login") {
        const again = await post({ action: "refresh", refresh_token: s.refresh_token });
        const fresh = await again.json().catch(() => ({}));
        if (again.ok && fresh.access_token) {
          keep(fresh);
          return call<T>(action, data, false);
        }
        keep(null);
        throw new Error("Please sign in again.");
      }
      if (!r.ok) throw new Error(out.error || "Something went wrong.");
      return out as T;
    },
    [keep],
  );

  const reload = useCallback(async () => {
    const d = await call<{ orders: Order[]; rows: ProductRow[]; mail: boolean }>("list");
    setOrders(d.orders);
    setRows(d.rows);
    setMail(d.mail);
    setLoaded(true);
  }, [call]);

  // is the back office connected at all?
  useEffect(() => {
    fetch("/api/store", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "status" }) })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ mode: "off", mail: false }));
  }, []);

  // load once signed in, then keep fresh: every minute while the tab is in front, and when it comes back
  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn) return;
    const tick = () => {
      if (document.visibilityState === "visible") reload().catch(() => {});
    };
    tick();
    const t = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [signedIn, reload]);

  useEffect(() => {
    const onHash = () => {
      setView(viewFromHash());
      setSheet(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // printing one order: draw the form, print, then put the screen back
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener("afterprint", done);
    const t = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  const products = useMemo(() => mergeAll(rows), [rows]);
  const putOrder = useCallback((o: Order) => setOrders((list) => (list.some((x) => x.id === o.id) ? list.map((x) => (x.id === o.id ? o : x)) : [o, ...list])), []);
  const signOut = () => {
    keep(null);
    setOrders([]);
    setRows([]);
    setLoaded(false);
    setSheet(null);
  };

  if (!session) return <Login status={status} onDone={keep} call={call} />;

  const state: BackOfficeState = { orders, rows, products, mail, email: session.email, call, putOrder, setRows, reload, toast, open: setSheet, print: setPrinting };
  const newCount = orders.filter((o) => o.status === "new").length;
  const go = (v: View) => {
    window.location.hash = v;
  };

  return (
    <BackOfficeContext.Provider value={state}>
      <div className={`bo${printing ? " printing" : ""}`}>
        <div className="app">
          <aside className="sb" aria-label="Sections">
            <div className="sb-brand">
              <span className="brand-dot" aria-hidden="true">紫</span>
              <span>Amethyst<small>Back office</small></span>
            </div>
            <nav className="sb-nav">
              {(Object.keys(VIEWS) as View[]).map((v) => {
                const Icon = ICONS[v];
                return (
                  <button key={v} type="button" className={view === v ? "is-on" : ""} onClick={() => go(v)}>
                    <Icon strokeWidth={1.6} aria-hidden />
                    <span>{VIEWS[v]}</span>
                    {v === "orders" && newCount > 0 && <b className="badge">{newCount}</b>}
                  </button>
                );
              })}
            </nav>
            <div className="sb-foot">
              <a className="sb-link" href="/" target="_blank" rel="noopener">View shop ↗</a>
              <span className="sb-who">{session.email}</span>
              <button className="sb-link" type="button" onClick={signOut}>Sign out</button>
            </div>
          </aside>

          <main className="main">
            {status?.mode === "preview" && (
              <p className="banner">Preview on this computer: these are made-up sample orders, and nothing here reaches the live shop. Connect Supabase to go live.</p>
            )}
            {!loaded ? (
              <div className="view"><p className="empty">Loading…</p></div>
            ) : (
              <>
                {view === "dashboard" && <Dashboard onSignOut={signOut} />}
                {view === "orders" && <OrdersView />}
                {view === "products" && <ProductsView />}
                {view === "customers" && <CustomersView />}
                {view === "finance" && <Finance />}
              </>
            )}
          </main>
        </div>

        {sheet?.type === "order" && <OrderSheet key={sheet.id} id={sheet.id} />}
        {sheet?.type === "customer" && <CustomerSheet customerKey={sheet.key} />}
        {sheet?.type === "add-order" && <AddOrder />}
        {sheet?.type === "product" && <ProductSheet key={sheet.slug} slug={sheet.slug} />}
        {sheet?.type === "new-product" && <ProductSheet key="new" slug={null} />}

        <p className={`toast${toastState.on ? " is-on" : ""}${toastState.bad ? " is-bad" : ""}`} role="status">{toastState.text}</p>
        <div className="print">{printing && <PrintForm order={printing} />}</div>
      </div>
    </BackOfficeContext.Provider>
  );
}

function Login({ status, onDone, call }: { status: { mode: string } | null; onDone: (s: Session) => void; call: BackOfficeState["call"] }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signIn = async (email: string, password: string) => {
    setBusy(true);
    setError("");
    try {
      onDone(await call<Session>("login", { email, password }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  };
  return (
    <div className="bo">
      <section className="login">
        <form
          className="login-box"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            signIn(String(f.get("email") ?? ""), String(f.get("password") ?? ""));
          }}
        >
          <p className="brand-mark">紫晶阁<small>Amethyst Pastry &amp; Cakes</small></p>
          <h1>Back office</h1>
          {status?.mode === "preview" ? (
            <>
              <p className="notice">Supabase is not connected yet. On this computer you can open a preview with made-up sample orders. No password is needed here; the live site will ask for the owner’s login.</p>
              <button className="btn btn-primary" type="button" disabled={busy} onClick={() => signIn("", "")}>Open the preview</button>
            </>
          ) : status?.mode === "off" ? (
            <p className="notice">The back office is not connected to Supabase yet. Add the Supabase keys in Vercel, redeploy, and this page becomes the sign-in.</p>
          ) : (
            <>
              <p className="login-sub">Sign in with your staff login.</p>
              <label><span>Email</span><input className="field" name="email" type="email" autoComplete="username" required /></label>
              <label><span>Password</span><input className="field" name="password" type="password" autoComplete="current-password" required /></label>
              <button className="btn btn-primary" type="submit" disabled={busy || !status}>{busy ? "Signing in…" : "Sign in"}</button>
            </>
          )}
          <p className="err" role="alert">{error}</p>
        </form>
      </section>
    </div>
  );
}
