import type { Category, Craft, ItemType, Material, Media, Product, Variant } from "@/payload-types"

// A product that holds all that a shopper has to see, with what it is chosen from, as the verdict reads it.

const at = { createdAt: "2026-12-21T00:00:00.000Z", updatedAt: "2026-12-21T00:00:00.000Z" }

const kantha: Craft = {
  id: 1,
  title: "Kantha",
  slug: "kantha",
  skuWord: "KANTHA",
  place: "Birbhum, West Bengal",
  summary: "Embroidery in running stitches.",
  thread: "running_stitch",
  ...at,
}
const saree: ItemType = {
  id: 1,
  title: "Saree",
  slug: "saree",
  plural: "sarees",
  skuCode: "SAR",
  ...at,
}
const textiles: Category = { id: 1, title: "Textiles", slug: "textiles", ...at }
export const material = (title: string, claims: Material["claims"] = []): Material => ({
  id: 1,
  title,
  claims,
  ...at,
})
export const photo = (id: number, alt: string): Media => ({
  id,
  alt,
  filename: `photo-${id}.webp`,
  width: 1000,
  height: 1250,
  ...at,
})

/** One of its options, published and whole. */
export const option = (id: number, label: string, more: Partial<Variant> = {}): Variant => ({
  id,
  product: 7,
  title: `Indigo Kantha saree — ${label}`,
  options: [{ id, variantType: 1, label, value: label.toLowerCase(), ...at }],
  inventory: 2,
  priceInINR: 330000,
  sku: `KANTHA-SAR-00${id}`,
  _status: "published",
  ...at,
  ...more,
})

export const whole: Product = {
  id: 7,
  title: "Indigo Kantha saree",
  subtitle: "Birds along the border",
  description: "An indigo saree with running stitch.",
  slug: "indigo-kantha-saree",
  photographs: [
    { image: photo(1, "The saree, spread out"), shows: "full" },
    { image: photo(2, "A bird, up close"), shows: "detail" },
    { image: photo(3, "The reverse"), shows: "reverse" },
  ],
  district: "Birbhum",
  state: "in-wb",
  materials: [material("Cotton", ["cotton"])],
  sizes: [{ measure: "length", centimetres: 550 }],
  included: [{ quantity: 1, item: "saree" }],
  stockNature: "small_batch",
  arrivedOn: "2026-12-21T00:00:00.000Z",
  inventory: 3,
  priceInINR: 320000,
  sku: "KANTHA-SAR-001",
  gstClass: "apparel_threshold",
  hsCode: "5208",
  parcel: { grams: 400, length: 30, width: 20, height: 5 },
  craft: kantha,
  itemType: saree,
  category: textiles,
  _status: "published",
  ...at,
}

/** It, sold as options. What it held itself before then still stands in its own fields. */
export const withOptions = (...docs: Variant[]): Product => ({
  ...whole,
  enableVariants: true,
  priceInINR: 0,
  sku: null,
  variants: { docs },
})
