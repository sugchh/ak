import { capitalise, countInWords, fullStop, listInWords, pieces } from "@/lib/copy"
import { nameOfState } from "@/lib/india"
import { amountProblem } from "@/lib/money"
import {
  FACTS,
  from,
  inCentimetres,
  inGrams,
  MEASURES,
  NOT_INCLUDED,
  STOCK,
} from "@/lib/product-words"
import type { Media, Product, Variant } from "@/payload-types"
import { numberOf } from "@/utilities/number-of"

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

type WithOptions = Pick<Partial<Product>, "enableVariants" | "variants">

/** The options of a product that shoppers may buy, in the order they were made: none while it is sold as itself. */
export const optionsOf = ({ enableVariants, variants }: WithOptions): Variant[] =>
  enableVariants
    ? (variants?.docs ?? [])
        .filter((option): option is Variant => isRead(option) && option._status === "published")
        .sort((a, b) => a.id - b.id)
    : []

/** The option that the page shows: the first that is left. Ticket #16 brings the choice between them. */
function optionShown(product: WithOptions): Variant | undefined {
  const options = optionsOf(product)
  return options.find(({ inventory }) => (inventory ?? 0) > 0) ?? options[0]
}

/** What a shopper can buy of a product: the product itself, or the option that its page shows. */
export const offerOf = (product: Sold & WithOptions): Offer =>
  asOffer(product.enableVariants ? (optionShown(product) ?? {}) : product)

/** What a shopper gets with what they buy, and how it is packed: of a product, or of an option of it (CAT-70). */
export type Held = Pick<Partial<Product>, "sizes" | "included" | "notIncluded" | "parcel">

/** The numbers of a parcel, in the order of the form. */
export const PARCEL = ["grams", "length", "width", "height"] as const
/** What an option may take from its product, each by its path in the form. */
export const INHERITABLE = [
  "sizes",
  "included",
  "notIncluded",
  "parcel.grams",
  "parcel.length",
  "parcel.width",
  "parcel.height",
] as const
export type Inheritable = (typeof INHERITABLE)[number]

/** As much of an option as says which fields are empty, which its form knows before it is saved. */
type Filled = Readonly<{
  sizes?: readonly unknown[] | null | undefined
  included?: readonly unknown[] | null | undefined
  notIncluded?: readonly unknown[] | null | undefined
  parcel?: Readonly<Partial<Record<(typeof PARCEL)[number], unknown>>> | undefined
}>

/**
 * The fields that an option takes from its product, since it has nothing there (CAT-70): its measurements as one list,
 * each number of its parcel by itself, and what's included together with what isn't. A 0 is something: it counts as
 * missing where it stands (CAT-8). The page, the verdict and the option's form all ask here which of the two holds.
 */
export function inheritedBy({
  sizes,
  included,
  notIncluded,
  parcel,
}: Filled): ReadonlySet<Inheritable> {
  const isNothingIncluded = !included?.length && !notIncluded?.length
  const isInherited: Readonly<Record<Inheritable, boolean>> = {
    sizes: !sizes?.length,
    included: isNothingIncluded,
    notIncluded: isNothingIncluded,
    "parcel.grams": parcel?.grams == null,
    "parcel.length": parcel?.length == null,
    "parcel.width": parcel?.width == null,
    "parcel.height": parcel?.height == null,
  }
  return new Set(INHERITABLE.filter((path) => isInherited[path]))
}

/** What holds for an option: each of these as it has it, or as its product does, by `inheritedBy`. */
export function heldBy(option: Held, product: Held) {
  const inherited = inheritedBy(option)
  const holderOf = (path: Inheritable) => (inherited.has(path) ? product : option)
  return {
    sizes: holderOf("sizes").sizes ?? null,
    included: holderOf("included").included ?? null,
    notIncluded: holderOf("notIncluded").notIncluded ?? null,
    parcel: {
      grams: holderOf("parcel.grams").parcel?.grams ?? null,
      length: holderOf("parcel.length").parcel?.length ?? null,
      width: holderOf("parcel.width").parcel?.width ?? null,
      height: holderOf("parcel.height").parcel?.height ?? null,
    },
  }
}

/** What holds for what the page shows: the product itself, or an option of it. */
function heldByShown(product: Held & WithOptions): Held {
  const option = optionShown(product)
  return option ? heldBy(option, product) : product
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

export type Fact = Readonly<{ term: string; words: string }>

/** Each measurement by its name, such as "Length" and "21 cm". One that is missing or 0 says nothing. */
const measured = ({ sizes }: Held): Fact[] =>
  (sizes ?? []).flatMap(({ measure, centimetres, of }) =>
    centimetres
      ? {
          term: MEASURES[measure],
          words: [of?.trim(), inCentimetres(centimetres)].filter(Boolean).join(" "),
        }
      : []
  )

/** What a shopper receives, such as "One diary. Pencils and vase not included." */
function includedWords({ included, notIncluded }: Held) {
  const items = (included ?? []).map(
    ({ quantity, item, note }) => `${countInWords(quantity)} ${item}${note ? ` (${note})` : ""}`
  )
  const clauses = [
    items.length > 0 && listInWords(items),
    notIncluded?.length && `${listInWords(notIncluded)} ${NOT_INCLUDED}`,
  ]
  return clauses.flatMap((clause) => (clause ? fullStop(capitalise(clause)) : [])).join(" ")
}

/** What an option is, by the name of the choice: "Blouse piece: Not included" (PRD-40). */
export const choiceOf = (
  { options }: Pick<Variant, "options">,
  { variantTypes }: Pick<Partial<Product>, "variantTypes">
): Fact[] =>
  options.filter(isRead).flatMap(({ label, variantType }) => {
    const kind = (variantTypes ?? []).filter(isRead).find(({ id }) => id === numberOf(variantType))
    return kind ? { term: kind.label, words: label } : []
  })

/**
 * What an option is called, by its values as they are now: "Small". One that it has from a kind of choice which the
 * product had before stays with it, and is no name while it has one of the product's own kind.
 */
export function nameOfOption(
  option: Pick<Variant, "options" | "title">,
  product: Pick<Partial<Product>, "variantTypes">
): string | null {
  const chosen = choiceOf(option, product).map(({ words }) => words)
  const values = option.options.filter(isRead).map(({ label }) => label)
  return (chosen.length > 0 ? chosen : values).join(", ") || option.title?.trim() || null
}

type Facts = Held &
  WithOptions &
  Pick<Partial<Product>, "materials" | "makingMethod" | "otherFacts" | "care" | "variantTypes">

const sameName = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase()

/** The rows under "About this piece": what it is made of, how, its sizes, what comes with it, and its care. */
export function factsOf(product: Facts): Fact[] {
  const { materials, makingMethod, otherFacts, care } = product
  const option = optionShown(product)
  const held = heldByShown(product)
  const chosen = option ? choiceOf(option, product) : []
  const isChosen = ({ name }: { name: string }) => chosen.some(({ term }) => sameName(term, name))
  const made = (materials ?? []).filter(isRead).map(({ title }) => title.toLowerCase())
  const rows: Fact[] = [
    { term: FACTS.material, words: capitalise(listInWords(made)) },
    { term: FACTS.method, words: isRead(makingMethod) ? makingMethod.title : "" },
    ...measured(held),
    ...chosen,
    ...(otherFacts ?? [])
      .filter((fact) => !isChosen(fact))
      .map(({ name, value }) => ({ term: name, words: value })),
    { term: FACTS.included, words: includedWords(held) },
    { term: FACTS.care, words: care ?? "" },
  ]
  return rows.filter(({ words }) => words.trim() !== "")
}

/** How many pieces a shopper receives, as the law on packed goods asks: "1 piece". */
export function netQuantity(product: Held & WithOptions): string | null {
  const { included } = heldByShown(product)
  const count = (included ?? []).reduce((sum, { quantity }) => sum + quantity, 0)
  return count > 0 ? pieces(count) : null
}

/**
 * What the product has for an option that takes it from there, as the option's form says it after "The product's: "
 * (CAT-71). It is null where the product has none either.
 */
export function inheritedWords(product: Held): Readonly<Record<Inheritable, string | null>> {
  const { sizes, included, notIncluded, parcel } = heldBy({}, product)
  const { grams, length, width, height } = parcel
  const size = (centimetres: number | null) => (centimetres ? inCentimetres(centimetres) : null)
  return {
    sizes:
      measured({ sizes })
        .map(({ term, words }) => `${term} ${words}`)
        .join(", ") || null,
    included: includedWords({ included }) || null,
    notIncluded: listInWords(notIncluded ?? []) || null,
    "parcel.grams": grams ? inGrams(grams) : null,
    "parcel.length": size(length),
    "parcel.width": size(width),
    "parcel.height": size(height),
  }
}
