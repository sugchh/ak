import { capitalise, countInWords, fullStop, listInWords, pieces } from "@/lib/copy"
import { nameOfState } from "@/lib/india"
import { amountProblem } from "@/lib/money"
import type { Media, Product, Variant } from "@/payload-types"

// What a product's page says of its product: pure functions over the product as Payload gives it, so the page reads and
// draws, and each rule is tried without a database. A field that nobody has filled in yet says nothing.

type StockNature = Product["stockNature"]

/** What stands before the words: a dot for plenty and another for the last few, a ring for none, and a clock. */
export type StockMark = "plenty" | "few" | "none" | "made"
export type StockLine = Readonly<{ mark: StockMark; words: string; rest?: string }>

const SOLD_OUT: StockLine = { mark: "none", words: "Sold out" }
const IN_STOCK: StockLine = { mark: "plenty", words: "In stock" }
/** A batch states its count while no more than this are left, and never more. */
const FEW = 5

/** What the page says of how many are left, by how the product's stock nature behaves (CAT-3). */
export function stockLine(nature: StockNature, left: number): StockLine {
  if (left <= 0) return SOLD_OUT
  switch (nature) {
    case "one_of_a_kind":
      return {
        mark: "plenty",
        words: "One of a kind.",
        rest: "The piece in the photos is the one you get.",
      }
    case "small_batch":
    case "assorted":
      return left <= FEW ? { mark: "few", words: `${left} left in this batch` } : IN_STOCK
    case "made_to_order":
      return { mark: "made", words: "Made after you order." }
    case null:
    case undefined:
      return IN_STOCK
  }
}

/** One thing that can be bought: its price in paise, how many are left, and its SKU. */
export type Offer = Readonly<{ price: number | null; left: number; sku: string | null }>

/** Payload gives a bare number for what it didn't read, or what the reader may not see. */
export const isRead = <Thing extends object>(
  thing: Thing | number | null | undefined
): thing is Thing => typeof thing === "object" && thing !== null

type Sold = Pick<Partial<Product>, "priceInINR" | "inventory" | "sku">
const asOffer = ({ priceInINR: price, inventory, sku }: Sold): Offer => ({
  price: price && amountProblem(price) === null ? price : null,
  left: inventory ?? 0,
  sku: sku?.trim() || null,
})

/**
 * What a shopper can buy of a product: the product itself, or the first of its options that is left, in the order
 * they were made. Ticket #16 brings the choice between them.
 */
export function offerOf(
  product: Sold & Pick<Partial<Product>, "enableVariants" | "variants">
): Offer {
  if (!product.enableVariants) return asOffer(product)
  const options = (product.variants?.docs ?? [])
    .filter((option): option is Variant => isRead(option) && option._status === "published")
    .sort((a, b) => a.id - b.id)
    .map(asOffer)
  return options.find(({ left }) => left > 0) ?? options[0] ?? asOffer({})
}

type Photographed = NonNullable<Product["photographs"]>[number]

/** The photographs that shoppers see: each picture that has its words. One without them is left out (CAT-9). */
export const shownPhotographs = ({ photographs }: Pick<Partial<Product>, "photographs">) =>
  (photographs ?? []).filter((each): each is Photographed & { image: Media } => {
    const { image } = each
    return isRead(image) && Boolean(image.width && image.height && image.alt?.trim())
  })

/** Where a product is from, after its craft's name: "from Birbhum, West Bengal" (PRD-35). */
export function provenanceOf({ district, state }: Pick<Partial<Product>, "district" | "state">) {
  const places = [district?.trim(), state && nameOfState(state)].filter(Boolean)
  return places.length > 0 ? `from ${places.join(", ")}` : null
}

/** What a shopper receives, such as "One diary. Pencils and vase not included." */
function includedWords({
  included,
  notIncluded,
}: Pick<Partial<Product>, "included" | "notIncluded">) {
  const items = (included ?? []).map(
    ({ quantity, item, note }) => `${countInWords(quantity)} ${item}${note ? ` (${note})` : ""}`
  )
  const clauses = [
    items.length > 0 && listInWords(items),
    notIncluded?.length && `${listInWords(notIncluded)} not included`,
  ]
  return clauses.flatMap((clause) => (clause ? fullStop(capitalise(clause)) : [])).join(" ")
}

const MEASURES = {
  length: "Length",
  width: "Width",
  height: "Height",
  diameter: "Diameter",
} as const

type Facts = Pick<
  Partial<Product>,
  "materials" | "makingMethod" | "sizes" | "otherFacts" | "included" | "notIncluded" | "care"
>
export type Fact = Readonly<{ term: string; words: string }>

/** The rows under "About this piece": what it is made of, how, its sizes, what comes with it, and its care. */
export function factsOf(product: Facts): Fact[] {
  const { materials, makingMethod, sizes, otherFacts, care } = product
  const made = (materials ?? []).filter(isRead).map(({ title }) => title.toLowerCase())
  const rows: Fact[] = [
    { term: "Material", words: capitalise(listInWords(made)) },
    { term: "Making method", words: isRead(makingMethod) ? makingMethod.title : "" },
    ...(sizes ?? []).map(({ measure, centimetres, of }) => ({
      term: MEASURES[measure],
      words: centimetres ? `${of?.trim() ? `${of.trim()} ` : ""}${centimetres} cm` : "",
    })),
    ...(otherFacts ?? []).map(({ name, value }) => ({ term: name, words: value })),
    { term: "What’s included", words: includedWords(product) },
    { term: "Care", words: care ?? "" },
  ]
  return rows.filter(({ words }) => words.trim() !== "")
}

/** How many pieces a shopper receives, as the law on packed goods asks: "1 piece". */
export function netQuantity({ included }: Pick<Partial<Product>, "included">): string | null {
  const count = (included ?? []).reduce((sum, { quantity }) => sum + quantity, 0)
  return count > 0 ? pieces(count) : null
}
