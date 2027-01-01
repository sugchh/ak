import { capitalise, countInWords, fullStop, listInWords, pieces } from "@/lib/copy"
import { nameOfState } from "@/lib/india"
import { amountProblem } from "@/lib/money"
import { FACTS, from, inCentimetres, MEASURES, NOT_INCLUDED, STOCK } from "@/lib/product-words"
import type { Media, Product, Variant } from "@/payload-types"

// What a product's page says of its product: pure functions over the product as Payload gives it, so the page reads and
// draws, and each rule is tried without a database. A field that nobody has filled in yet says nothing.

type StockNature = Product["stockNature"]

/** How many are left, in a small panel whose dot is one colour for plenty and another for the last few. */
export type StockCount = Readonly<{ mark: "plenty" | "few"; words: string }>
/** What the page says of a product's stock: a tag beside its price and what goes with it, or its count alone there. */
export type StockLine = Readonly<
  | { state: "sold"; tag: string }
  | { state: "one" | "made"; tag: string; means: string }
  | { state: "assorted"; tag: string; count: StockCount }
  | { state: "counted"; count: StockCount }
>

const IN_STOCK: StockCount = { mark: "plenty", words: STOCK.plenty }
/** A batch states its count while no more than this are left, and never more. */
const FEW = 5
const countOf = (left: number): StockCount =>
  left <= FEW ? { mark: "few", words: STOCK.few(left) } : IN_STOCK

/** What the page says of a product's stock, by how its stock nature behaves (CAT-3). */
export function stockLine(nature: StockNature, left: number): StockLine {
  if (left <= 0) return { state: "sold", tag: STOCK.sold }
  switch (nature) {
    case "one_of_a_kind":
      return { state: "one", tag: STOCK.one, means: STOCK.oneMeans }
    case "small_batch":
      return { state: "counted", count: countOf(left) }
    case "assorted":
      return { state: "assorted", tag: STOCK.assorted, count: countOf(left) }
    case "made_to_order":
      return { state: "made", tag: STOCK.made, means: STOCK.madeMeans }
    case null:
    case undefined:
      return { state: "counted", count: IN_STOCK }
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
  return places.length > 0 ? from(places.join(", ")) : null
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
    notIncluded?.length && `${listInWords(notIncluded)} ${NOT_INCLUDED}`,
  ]
  return clauses.flatMap((clause) => (clause ? fullStop(capitalise(clause)) : [])).join(" ")
}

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
    { term: FACTS.material, words: capitalise(listInWords(made)) },
    { term: FACTS.method, words: isRead(makingMethod) ? makingMethod.title : "" },
    ...(sizes ?? []).map(({ measure, centimetres, of }) => ({
      term: MEASURES[measure],
      words: centimetres ? [of?.trim(), inCentimetres(centimetres)].filter(Boolean).join(" ") : "",
    })),
    ...(otherFacts ?? []).map(({ name, value }) => ({ term: name, words: value })),
    { term: FACTS.included, words: includedWords(product) },
    { term: FACTS.care, words: care ?? "" },
  ]
  return rows.filter(({ words }) => words.trim() !== "")
}

/** How many pieces a shopper receives, as the law on packed goods asks: "1 piece". */
export function netQuantity({ included }: Pick<Partial<Product>, "included">): string | null {
  const count = (included ?? []).reduce((sum, { quantity }) => sum + quantity, 0)
  return count > 0 ? pieces(count) : null
}
