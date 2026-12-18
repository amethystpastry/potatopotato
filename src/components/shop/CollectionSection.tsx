import ProductCard from "./ProductCard";
import Reveal from "../ui/Reveal";
import { queue } from "@/lib/queue";
import { collections, type Collection, type Product } from "@/lib/products";
import { getCatalogue } from "@/lib/catalogueServer";
import { T } from "@/lib/i18n";
import { categoryLabel, collectionBlurb, collectionLabel } from "@/lib/productText";
import { cnyGroups } from "@/data/cny2027";

function Grid({ items, priority = false }: { items: Product[]; priority?: boolean }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-10 md:gap-x-6">
      {items.map((p, i) => (
        <Reveal key={p.slug} from="left" delay={queue(i)}>
          <ProductCard product={p} priority={priority && i < 4} />
        </Reveal>
      ))}
    </div>
  );
}

export default async function CollectionSection({ id, first = false }: { id: Collection; first?: boolean }) {
  const c = collections[id];
  const items = (await getCatalogue()).filter((p) => p.collection === id);
  if (items.length === 0) return null;

  // Collections whose products carry a `group` (the CNY range) are shown in sub-sections.
  const groups = cnyGroups
    .map((g) => ({ ...g, items: items.filter((p) => p.group === g.id) }))
    .filter((g) => g.items.length > 0);
  const ungrouped = items.filter((p) => !groups.some((g) => g.id === p.group));

  return (
    <section id={id} className="scroll-mt-28 py-14 md:py-20 border-t border-line first:border-t-0">
      <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div>
          <p className="eyebrow mb-3">
            <T
              en={`${categoryLabel(c.category, "en")} · ${items.length} designs`}
              zh={`${categoryLabel(c.category, "zh")} · ${items.length} 款`}
            />
          </p>
          <h2 className="font-display text-2xl md:text-3xl lg:text-4xl leading-tight"><T en={c.label} zh={collectionLabel(id, "zh")} /></h2>
        </div>
        <p className="text-muted max-w-md md:text-right"><T en={c.blurb} zh={collectionBlurb(id, "zh")} /></p>
      </Reveal>

      {groups.length === 0 ? (
        <Grid items={items} priority={first} />
      ) : (
        <div className="space-y-16">
          {groups.map((g, gi) => (
            <div key={g.id} id={`${id}-${g.id}`} className="scroll-mt-40">
              <Reveal className="mb-7 flex items-center gap-4">
                <h3 className="font-display text-xl md:text-2xl text-[#7a0f14]"><T en={g.en} zh={g.zh} /></h3>
                <span className="text-xs tracking-[0.18em] text-[#8a6a1f]"><T en={g.zh} zh={g.en} /></span>
                <span className="h-px flex-1 bg-gradient-to-r from-[#c9a24d]/60 to-transparent" aria-hidden />
              </Reveal>
              <Grid items={g.items} priority={first && gi === 0} />
            </div>
          ))}
          {ungrouped.length > 0 && <Grid items={ungrouped} />}
        </div>
      )}
    </section>
  );
}
