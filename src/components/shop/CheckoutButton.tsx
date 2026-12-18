"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { useCart } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { LEAD_DAYS, MAX_DAYS_AHEAD, addDays, sgToday } from "@/lib/backoffice/dates";

const DATE_KEY = "amethyst-order-date";

export default function CheckoutButton({ className = "" }: { className?: string }) {
  const items = useCart((s) => s.items);
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const earliest = addDays(sgToday(), LEAD_DAYS);
  // remembered while the customer moves between the bag drawer and the bag page
  const [date, setDate] = useState(() => {
    if (typeof window === "undefined") return "";
    const kept = sessionStorage.getItem(DATE_KEY) ?? "";
    return kept >= earliest ? kept : "";
  });
  const pick = (v: string) => {
    setDate(v);
    setError(null);
    try {
      sessionStorage.setItem(DATE_KEY, v);
    } catch {
      /* private mode */
    }
  };

  const checkout = async () => {
    if (!date || date < earliest) {
      setError(t(`Please choose your collection or delivery date (at least ${LEAD_DAYS} days from today).`, `请选择自取或送货日期（至少提前 ${LEAD_DAYS} 天）。`));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, items: items.map(({ slug, variantId, qty, message }) => ({ slug, variantId, qty, message })) }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error ?? "Checkout unavailable");
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setLoading(false);
    }
  };

  return (
    <div className={className}>
      <label className="block mb-4">
        <span className="block text-[0.65rem] tracking-[0.2em] uppercase text-muted mb-2">
          {t("Collection / delivery date", "自取 / 送货日期")}
        </span>
        <input
          type="date"
          value={date}
          min={earliest}
          max={addDays(sgToday(), MAX_DAYS_AHEAD)}
          onChange={(e) => pick(e.target.value)}
          suppressHydrationWarning
          className="w-full rounded-md border border-line bg-white px-4 py-3 text-sm outline-none focus:border-amethyst transition-colors"
        />
        <span className="mt-1.5 block text-xs text-muted">{t(`We need at least ${LEAD_DAYS} days’ notice.`, `请至少提前 ${LEAD_DAYS} 天预订。`)}</span>
      </label>
      <button type="button" onClick={checkout} disabled={loading || items.length === 0} className="btn btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed">
        <Lock size={14} /> {loading ? t("Redirecting to Stripe…", "正在前往 Stripe…") : t("Secure checkout", "安全结账")}
      </button>
      {error && <p className="mt-3 text-sm text-red-600 text-center" role="alert">{error}</p>}
      <p className="mt-3 text-center text-[0.65rem] tracking-[0.15em] uppercase text-muted">
        {t("PayNow · Cards · Apple Pay · Google Pay", "PayNow · 信用卡 · Apple Pay · Google Pay")}
      </p>
    </div>
  );
}
