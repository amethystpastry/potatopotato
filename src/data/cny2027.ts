// Chinese New Year 2027 (Year of the Goat), from Amethyst's "Festive Collection
// 2027" brochure. The products themselves live in `@/lib/products`; each one's
// `group` is an id below, which sets the sub-sections of the shop's CNY section.

export const cnyGroups: { id: string; en: string; zh: string }[] = [
  { id: "pineapple-tarts", en: "Pineapple Tarts", zh: "黄梨挞" },
  { id: "love-letters", en: "Love Letters", zh: "蛋卷" },
  { id: "butter-slice", en: "Butter Slice", zh: "薄脆" },
  { id: "traditional-cookies", en: "Traditional Cookies", zh: "传统饼干" },
  { id: "premium-snacks", en: "Premium Snacks", zh: "精选零食" },
  { id: "rolls-samosas", en: "Rolls & Samosas", zh: "春卷与酥角" },
];

// Photo cards shown in the homepage CNY section, pineapple tarts first.
export const cnyFeaturedSlugs = [
  "pineapple-ball",
  "pineapple-cheese",
  "pineapple-blossom-tart",
  "mini-love-letters",
  "kueh-bangkit-sago",
  "almond-cookies",
  "crispy-thin-almond-slice",
  "truffle-samosa",
];
