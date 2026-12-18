import type { Metadata } from "next";
import BackOffice from "@/components/store/BackOffice";
import "./store.css";

// The owner's back office: orders, products, stock, customers. Staff only, never listed by search engines.
export const metadata: Metadata = {
  title: "Back office",
  robots: { index: false, follow: false },
};

export default function StorePage() {
  return <BackOffice />;
}
