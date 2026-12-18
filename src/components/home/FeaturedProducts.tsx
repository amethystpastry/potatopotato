import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ProductCard from "../shop/ProductCard";
import Reveal from "../ui/Reveal";
import { queue } from "@/lib/queue";
import { getCatalogue } from "@/lib/catalogueServer";
import { T } from "@/lib/i18n";

export default async function FeaturedProducts() {
  const items = (await getCatalogue()).filter((p) => p.featured).slice(0, 8);
  return (
    <section className="bg-cream py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 md:gap-x-6">
          {items.map((p, i) => (
            <Reveal key={p.slug} from="left" delay={queue(i)}>
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
        <div className="mt-14 flex justify-center gap-3">
          <Link href="/cakes" className="btn btn-primary"><T en="All cakes" zh="全部蛋糕" /></Link>
          <Link href="/pastries" className="btn btn-outline"><T en="All pastries" zh="全部糕点" /> <ArrowRight size={14} /></Link>
        </div>
      </div>
    </section>
  );
}
