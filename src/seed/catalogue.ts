import type { RequiredDataFromCollectionSlug } from "payload"

// The sample data of the store: real products of the old store's catalogue, as shoppers and couriers need them. The
// old catalogue's SKUs, the supplier's and the owner's notes, and the names of the original files stay out (CAT-40).
// Each ticket adds its own part, and ticket #20 adds the rest of the 73 products and the button that fills a store.

/** What a list of the admin panel takes for each of its documents. */
type Kept<List extends "crafts" | "itemTypes" | "categories"> = RequiredDataFromCollectionSlug<List>

export const CRAFTS: Kept<"crafts">[] = [
  {
    title: "Kantha",
    slug: "kantha",
    spellings: ["Katha", "Nakshi kantha"],
    skuWord: "KANTHA",
    place: "Birbhum, West Bengal",
    summary:
      "Embroidery in simple running stitches, traditionally worked through layers of old sarees and dhotis.",
    thread: "running_stitch",
  },
]

export const ITEM_TYPES: Kept<"itemTypes">[] = [
  {
    title: "Diary",
    slug: "diary",
    plural: "diaries",
    skuCode: "DIA",
    everydayNames: ["notebook", "journal"],
  },
]

export const CATEGORIES: Kept<"categories">[] = [
  { title: "Home and living", slug: "home-and-living" },
]

export const MATERIALS = ["Textile", "Paper"]

type ProductData = RequiredDataFromCollectionSlug<"products">
type Photographed = NonNullable<ProductData["photographs"]>[number]

/** A product with the names of what it is chosen from, and its photographs as files of this folder. */
export type SampleProduct = Omit<
  ProductData,
  "craft" | "itemType" | "category" | "materials" | "photographs" | "arrivedOn" | "_status"
> &
  Readonly<{
    craft: string
    itemType: string
    category: string
    materials: string[]
    photographs: { file: string; alt: string; shows?: Photographed["shows"] }[]
    /** How many days before the store is filled it arrived, so that the newest batch is always recent (CAT-43). */
    arrivedDaysAgo: number
  }>

export const PRODUCTS: SampleProduct[] = [
  {
    title: "Sky Blue Floral Diary",
    slug: "sky-blue-floral-diary",
    description:
      "A vivid sky-blue diary cover with rust, cream and gold-toned floral motifs over rows of pale running stitches. A small tab fastener closes the cover; the pattern continues across the back cover, and the diary has a plain inner cover and unruled-looking pages.",
    craft: "Kantha",
    itemType: "Diary",
    category: "Home and living",
    photographs: [
      {
        file: "./photographs/sky-blue-floral-diary-1.webp",
        alt: "Sky Blue Floral Diary standing closed, showing the front cover of rust, cream and gold toned flowers and the tab fastener.",
      },
      {
        file: "./photographs/sky-blue-floral-diary-2.webp",
        alt: "Sky Blue Floral Diary from the back, showing the floral pattern continuing across the back cover.",
        shows: "reverse",
      },
      {
        file: "./photographs/sky-blue-floral-diary-3.webp",
        alt: "Sky Blue Floral Diary open, showing the plain inner cover and blank white pages.",
        shows: "full",
      },
    ],
    district: "Birbhum",
    state: "in-wb",
    materials: ["Textile", "Paper"],
    sizes: [
      { measure: "length", centimetres: 21 },
      { measure: "width", centimetres: 15 },
    ],
    included: [{ quantity: 1, item: "diary" }],
    notIncluded: [
      "pencils",
      "pencil sharpener",
      "vase",
      "notebooks",
      "binder clips",
      "paper clips",
    ],
    care: "Keep the paper and cover dry. Remove loose dust gently with a soft dry brush; avoid rubbing raised stitches. Do not wash or immerse. Store away from strong sunlight, heat and damp.",
    stockNature: "small_batch",
    arrivedDaysAgo: 3,
    inventory: 3,
    priceInINR: 75000,
    sku: "KANTHA-DIA-001",
    gstClass: "flat_18",
    hsCode: "4820",
    parcel: { grams: 450, length: 26, width: 20, height: 5 },
  },
]
