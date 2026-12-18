"use client";

import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import ProductCard from "../shop/ProductCard";
import Reveal from "../ui/Reveal";
import WhatsAppIcon from "../ui/WhatsAppIcon";
import { queue } from "@/lib/queue";
import type { Product } from "@/lib/products";
import { useCatalogue } from "@/lib/useCatalogue";
import { useT } from "@/lib/i18n";
import { site } from "@/data/site";
import { cnyFeaturedSlugs } from "@/data/cny2027";

export default function CnyShop() {
  const t = useT();
  const { bySlug } = useCatalogue();
  const featured = cnyFeaturedSlugs.map(bySlug).filter((p): p is Product => Boolean(p));
  return (
    <section id="cny-shop" className="relative scroll-mt-24 overflow-hidden bg-[#fbf4e8] py-20 md:py-28">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#7a0f14] via-[#c9a24d] to-[#7a0f14]" aria-hidden />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow mb-4 !text-[#a81b1f]">{t("Festive Collection 2027 · Year of the Goat", "2027 贺岁系列 · 羊年")}</p>
          <h2 className="font-display text-2xl md:text-3xl lg:text-4xl leading-tight text-ink">
            {t("Chinese New Year Shopping", "新春年货选购")}
          </h2>
          <p className="mt-5 text-base md:text-lg leading-relaxed text-muted">
            {t(
              "Pineapple tarts, love letters, butter slices and cookies, baked fresh for the reunion table. Free delivery on orders of S$150 and above, or collect for free at Greenridge and Woodlands.",
              "黄梨挞、蛋卷、薄脆与饼干，为团圆饭桌新鲜烘焙。订单满 S$150 免运费，也可在 Greenridge 与 Woodlands 免费自取。",
            )}
          </p>
        </Reveal>

        <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 md:gap-x-6">
          {featured.map((p, i) => (
            <Reveal key={p.slug} from="left" delay={queue(i)}>
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>

        <Reveal className="mt-14 flex flex-col items-center gap-6 text-center">
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/pastries#cny" className="btn btn-primary">{t("Shop the full CNY collection", "选购全部新春年饼")} <ArrowRight size={14} /></Link>
            <a
              href={`https://wa.me/${site.whatsapp}?text=${encodeURIComponent("Hi Amethyst! I'd like to order from the CNY 2027 collection.")}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-whatsapp"
            >
              <WhatsAppIcon size={16} /> {t("Order on WhatsApp", "WhatsApp 订购")}
            </a>
          </div>
          <p className="inline-flex items-start gap-2 text-sm text-muted">
            <MapPin size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-[#a81b1f]" />
            {t(
              "Visit our CNY booth at Takashimaya Shopping Centre, 391 Orchard Road, Basement 2.",
              "欢迎光临我们的新春展销摊位：高岛屋购物中心，乌节路 391 号，地下 2 层。",
            )}
          </p>
        </Reveal>
      </div>
    </section>
  );
}
