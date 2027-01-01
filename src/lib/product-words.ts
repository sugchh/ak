// What every product's page says besides what the store owner wrote of the product: its headings, the names of its facts,
// and how many are left. The store's behaviour or the law depends on them, so they stay in the code, all in this one
// file (CAT-60).

export const HEADINGS = { about: "About this piece", seller: "Seller details" } as const

export const INCLUDING_GST = "incl. GST"

/** The names of the facts under "About this piece". */
export const FACTS = {
  material: "Material",
  method: "Making method",
  included: "What’s included",
  care: "Care",
} as const
export const MEASURES = {
  length: "Length",
  width: "Width",
  height: "Height",
  diameter: "Diameter",
} as const
export const NOT_INCLUDED = "not included"

/** What the law on packed goods asks a seller to state. */
export const SELLER = {
  name: "Generic name",
  quantity: "Net quantity",
  price: "MRP",
  taxes: "inclusive of all taxes",
  origin: "Country of origin",
  country: "India",
  code: "Piece code",
} as const

/** How many are left, by what the product's stock nature lets the page say (CAT-3). */
export const STOCK = {
  none: "Sold out",
  plenty: "In stock",
  one: "One of a kind.",
  oneMeans: "The piece in the photos is the one you get.",
  made: "Made after you order.",
  few: (left: number) => `${left} left in this batch`,
} as const

/** The name of the row of photographs, for a screen reader. */
export const PHOTOS = "Photos"
