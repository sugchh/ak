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
  chest: "Chest",
  waist: "Waist",
  shoulder: "Shoulder",
  sleeve: "Sleeve",
} as const
export const NOT_INCLUDED = "not included"
export const inCentimetres = (size: number) => `${size} cm`
export const inGrams = (weight: number) => `${weight} g`
/** Where it is from, after its craft's name. */
export const from = (place: string) => `from ${place}`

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

/** A product's stock, by what its stock nature lets the page say (CAT-3): a tag, what it means, and a count. */
export const STOCK = {
  sold: "Sold out",
  one: "One of a kind",
  oneMeans: "The piece in the photos is the one you get.",
  assorted: "Assorted design",
  made: "Made to order",
  madeMeans: "Made after you order.",
  plenty: "In stock",
  few: (left: number) => `${left} left in this batch`,
} as const

/** The name of the row of photographs, for a screen reader. */
export const PHOTOS = "Photos"
/** What each photograph is called there, by what the store owner says that it shows, and the main one by itself. */
export const PHOTO_NAMES = {
  main: "The main photo.",
  full: "The piece in full.",
  detail: "Up close.",
  scale: "For scale.",
  reverse: "The reverse.",
  label: "The label.",
  context: "In its setting.",
} as const
/** Its place among them, in a slide and by itself. */
export const placeAmong = (index: number, count: number) => `${index + 1} of ${count}`
export const photoName = (index: number, count: number) => `Photo ${placeAmong(index, count)}`
