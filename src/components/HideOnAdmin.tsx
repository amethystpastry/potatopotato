"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Hides the public site chrome (header, footer, cart, WhatsApp) inside the back office (/store) and /admin. */
export default function HideOnAdmin({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return /^\/(admin|store)(\/|$)/.test(pathname) ? null : <>{children}</>;
}
