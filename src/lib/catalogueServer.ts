// The live catalogue for server components and route handlers.
import { mergeCatalogue, type PublicRow } from "./catalogue";
import { productRows } from "./backoffice/db";

const BLANK = { name: null, name_zh: null, description: null, description_zh: null, collection: null, group_id: null, image: null, badge: null, variants: null, featured: null, stock: null };

/** The owner's changes to the catalogue (cached; refreshed the moment something is saved in the back office). */
export async function publicRows(): Promise<PublicRow[]> {
  try {
    return (await productRows()).map((r) =>
      r.hidden
        ? { ...BLANK, slug: r.slug, custom: r.custom, hidden: true } // a hidden product: nothing about it leaves the server
        : {
            slug: r.slug, custom: r.custom, name: r.name, name_zh: r.name_zh, description: r.description, description_zh: r.description_zh,
            collection: r.collection, group_id: r.group_id, image: r.image, badge: r.badge, variants: r.variants, hidden: false,
            featured: r.featured, stock: r.stock,
          },
    );
  } catch (e) {
    // the shop must stay up if the database is unreachable: fall back to the built-in catalogue
    console.error("[catalogue]", e instanceof Error ? e.message : e);
    return [];
  }
}
export const getCatalogue = async () => mergeCatalogue(await publicRows());
