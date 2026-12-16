"use client";

import { site } from "@/data/site";
import { money } from "@/lib/format";
import { useT } from "@/lib/i18n";

/** "Add S$X more for free delivery" under the bag subtotal, or a tick once it applies. */
export default function FreeDeliveryNote({ subtotal, className = "" }: { subtotal: number; className?: string }) {
  const t = useT();
  const left = site.freeDeliveryFrom - subtotal;
  const pct = Math.min(100, (subtotal / site.freeDeliveryFrom) * 100);
  return (
    <div className={className}>
      <p className="text-xs text-ink/80">
        {left <= 0
          ? t("You get free island-wide delivery.", "您已享有全岛免费送货。")
          : t(`Add ${money(left)} more for free delivery (orders ${money(site.freeDeliveryFrom)}+).`, `再买 ${money(left)} 即可免费送货（满 ${money(site.freeDeliveryFrom)}）。`)}
      </p>
      <div className="mt-2 h-1 rounded-full bg-line overflow-hidden" aria-hidden="true">
        <div className="h-full bg-amethyst transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
