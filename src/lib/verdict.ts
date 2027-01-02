import { addressProblem } from "@/lib/product-address"
import { lintClaims, type Backing } from "@/lib/claims"
import { amountProblem } from "@/lib/money"
import {
  choiceOf,
  isRead,
  nameOfOption,
  inheritedBy,
  offerOf,
  optionsOf,
  PARCEL,
  shownPhotographs,
  type Held,
  type Inheritable,
} from "@/lib/product"
import { skuProblem, skuStart } from "@/lib/sku"
import type { MakingMethod, Material, Product, Variant } from "@/payload-types"

// Whether shoppers can see a product, and why not: the one set of rules, which everything asks (CAT-7). It is the old
// store's publish gate, without what belonged to Medusa, and with the store owner's changes of CAT-8 and CAT-9. It
// reads a product with all that it is chosen from, as lib/data/verdicts.ts gives one, and no database. Nothing here
// refuses a save: a reason says what to fill in, and where.

/** A field of the admin panel: the list that its form belongs to, the number of the document, and the field's path. */
export type Place = Readonly<{
  list: "products" | "variants" | "media"
  id: number
  path: string
}>

/** One thing that keeps a product from shoppers, or that would be better otherwise. */
export type Reason = Readonly<{
  /** What the field is of, when that isn't the product itself: "Option Small", "Photograph 2 (saree.webp)". */
  of?: string
  /** Where that is an option, the row of a list of its own that holds the field: "Measurement 1". */
  row?: string
  at: Place
  /** What is wrong, as it stands after the field's label: "missing". */
  says: string
}>

export type Verdict = Readonly<{
  /** What shoppers see of it. A hidden one is published all the same. */
  state: "shown" | "hidden" | "draft" | "trash"
  /** Whether nothing of it is left. Its page stays, and says that it has sold. */
  isSold: boolean
  /** What keeps it from shoppers, or would once it is published, each thing by itself. */
  needs: readonly Reason[]
  /** What hides nothing, and is worth a look. */
  notes: readonly Reason[]
}>

const MISSING = "missing"
const ZERO = "0, which counts as missing"

/** A weight below this was probably typed in kilograms (CAT-14). */
const LIGHT = 20
export const VERY_LIGHT = "This is very light. Is the weight in grams?"
export const isVeryLight = (grams: unknown) =>
  typeof grams === "number" && grams > 0 && grams < LIGHT

type Finding = Reason & Readonly<{ hides: boolean }>
/** What is wrong with a field, or nothing. */
type Says = string | null | undefined | false

/** Makes what is found in the fields of one document: `needs` hides the product, and `notes` doesn't. */
function formOf(list: Place["list"], id: number, of?: string, row?: string) {
  const found =
    (hides: boolean) =>
    (path: string, ...all: Says[]): Finding[] =>
      all.flatMap((says) =>
        says
          ? [{ hides, ...(of && { of }), ...(row && { row }), at: { list, id, path }, says }]
          : []
      )
  return { needs: found(true), notes: found(false) }
}

const wordsProblem = (words: string | null | undefined) => (words?.trim() ? null : MISSING)
/** What is wrong with a number that has to be there, and that has to be more than 0 (CAT-8). */
const numberProblem = (value: number | null | undefined) =>
  value === 0 ? ZERO : value == null || value < 0 ? MISSING : null
/** An amount that the store would refuse says why, and a 0 is none for a price (CAT-8). */
const priceProblem = (price: number | null | undefined) =>
  price ? amountProblem(price) : numberProblem(price)

/** What is wrong with one of the things that the product is chosen from, such as its craft. */
function choiceProblem(choice: { title: string } | number | null | undefined): string | null {
  // One that was deleted is gone from the product, or is a bare number.
  if (!isRead(choice)) return MISSING
  return "_status" in choice && choice._status === "draft"
    ? `${choice.title} isn’t published`
    : null
}

/** A copy of an item type has no code for SKUs until somebody types one, and its products can't have theirs. */
const codeProblem = (itemType: Product["itemType"]) =>
  isRead(itemType) && !itemType.skuCode?.trim() ? `${itemType.title} has no SKU code yet` : null

/** What the facts of a product say that it was woven on. */
const loomsOf = ({ otherFacts }: Product) =>
  (otherFacts ?? []).filter(({ name }) => name.trim().toLowerCase() === "loom")
/** A power loom is no handloom, whatever a making method says: the Handloom Reservation Act. */
const isHandloom = ({ value }: { value: string }) => !/power/i.test(value)

/** What the words of a product may claim, by its facts. */
function backingOf(product: Product): Backing {
  const { materials, makingMethod } = product
  const sources = [...(materials ?? []), makingMethod].filter(isRead<Material | MakingMethod>)
  const names = (product.otherFacts ?? []).map(({ name }) => name.trim().toLowerCase())
  return {
    claims: new Set(sources.flatMap(({ claims }) => claims ?? [])),
    hasLoom: loomsOf(product).some(isHandloom),
    hasDyes: names.some((name) => /\bdyes?$/.test(name)),
  }
}

/** The claims of a text that nothing backs. */
const claimsIn = (text: string | null | undefined, ...how: [Backing, { isOfOtherThings: true }?]) =>
  lintClaims(text ?? "", ...how).map(({ word, reason }) => `says “${word}”, which ${reason}`)

/** Its photographs. One that shoppers can't see is left out by itself, until it was the last of them (CAT-9). */
function judgePhotographs(product: Product, by: Backing): Finding[] {
  const { needs, notes } = formOf("products", product.id)
  const rows = product.photographs ?? []
  if (rows.length === 0) return needs("photographs", MISSING)
  const shown = shownPhotographs(product)
  const isSeen = shown.length > 0
  const each = rows.flatMap(({ image }, at) => {
    const name = `Photograph ${at + 1}`
    const row = formOf("products", product.id, name)
    const inRow = isSeen ? row.notes : row.needs
    if (!isRead(image)) return inRow(`photographs.${at}.image`, MISSING)
    const own = formOf("media", image.id, image.filename ? `${name} (${image.filename})` : name)
    const why = isSeen ? "so shoppers don’t see this photograph" : "and no photograph has its words"
    return [
      inRow(`photographs.${at}.image`, !(image.width && image.height) && "no picture"),
      own.needs("alt", ...claimsIn(image.alt, by)),
      (isSeen ? own.notes : own.needs)("alt", !image.alt?.trim() && `missing, ${why}`),
    ].flat()
  })
  if (!isSeen) return each
  const isClose = shown.some(({ shows }) => shows === "detail" || shows === "scale")
  return [
    ...each,
    ...notes(
      "photographs",
      shown.length < 3 && "fewer than three",
      !isClose && "none is up close or for scale"
    ),
  ]
}

const nameOf = (option: Variant, product: Product) =>
  `Option ${nameOfOption(option, product) ?? option.id}`

/** Makes what is found in the form of an option, in a row of a list of its or not. */
const formOfOption = (option: Variant, product: Product, row?: string) =>
  formOf("variants", option.id, nameOf(option, product), row)

/** Of a field that an option takes from its product, which has nothing there. */
const NEITHER = "missing, and the product has none either"
/** Of the measurements that an option takes from its product, while another has its own (CAT-71). */
const ARE_RIGHT =
  "the product’s, while another option has its own. Are they right for this one too?"

/** Who holds a field: the options that have their own there, and those that take the product's. */
function holdersOf(product: Product, path: Inheritable) {
  const options = optionsOf(product)
  const takes = (option: Variant) => inheritedBy(option).has(path)
  return {
    own: options.filter((option) => !takes(option)),
    taking: options.filter(takes),
    isSoldAsItself: options.length === 0,
  }
}

/** What is wrong with a field, by what stands in the form that has it. */
type ProblemIn = (held: Held) => Says

/**
 * Asks for a field of all that shoppers may buy: of the product itself, or of each option, which may take the
 * product's. What both lack is missing for the option, and the reason names that one (CAT-71).
 */
function ask(
  product: Product,
  as: "needs" | "notes",
  path: Inheritable,
  problemIn: ProblemIn
): Finding[] {
  const { own, taking, isSoldAsItself } = holdersOf(product, path)
  const ofProduct = problemIn(product)
  if (isSoldAsItself) return formOf("products", product.id)[as](path, ofProduct)
  return [
    ...own.flatMap((option) => formOfOption(option, product)[as](path, problemIn(option))),
    ...taking.flatMap((option) => formOfOption(option, product)[as](path, ofProduct && NEITHER)),
  ]
}

/** A form of the admin panel: what it holds, and what makes the findings in it, or in a row of a list there. */
type Form = Readonly<{ holds: Held; formAt: (row?: string) => ReturnType<typeof formOf> }>

/**
 * The forms of which a field holds for something that shoppers may buy: the product's while it is sold as itself or an
 * option takes the field from it, and that of each option which has its own.
 */
function formsWith(product: Product, path: Inheritable): Form[] {
  const { own, taking, isSoldAsItself } = holdersOf(product, path)
  const ofProduct: Form = {
    holds: product,
    formAt: (row) => formOf("products", product.id, row),
  }
  return [
    ...(isSoldAsItself || taking.length > 0 ? [ofProduct] : []),
    ...own.map((option) => ({
      holds: option,
      formAt: (row?: string) => formOfOption(option, product, row),
    })),
  ]
}

/**
 * Its measurements. Without one it is on sale all the same, by the store owner's word (CAT-8). Where some options have
 * their own, the product's may be wrong for the others, and nobody but the store owner knows (CAT-71).
 */
function judgeSizes(product: Product, by: Backing): Finding[] {
  const { own, taking } = holdersOf(product, "sizes")
  // A size that is missing or 0 holds for nobody.
  const isMixed = own.length > 0 && product.sizes?.some(({ centimetres }) => centimetres)
  return [
    ...ask(product, "notes", "sizes", ({ sizes }) => !sizes?.length && MISSING),
    ...(isMixed ? taking : []).flatMap((option) =>
      formOfOption(option, product).notes("sizes", ARE_RIGHT)
    ),
    ...formsWith(product, "sizes").flatMap(({ holds, formAt }) =>
      (holds.sizes ?? []).flatMap(({ centimetres, of }, at) => {
        const { needs, notes } = formAt(`Measurement ${at + 1}`)
        return [
          ...notes(`sizes.${at}.centimetres`, numberProblem(centimetres)),
          ...needs(`sizes.${at}.of`, ...claimsIn(of, by)),
        ]
      })
    ),
  ]
}

/** The other facts, whose words claim as much as a description does (CAT-54). */
const judgeFacts = ({ id, otherFacts }: Product, by: Backing): Finding[] =>
  (otherFacts ?? []).flatMap(({ name, value }, at) =>
    // A shopper reads the two as one, such as "Seal: Silk Mark".
    formOf("products", id, `Fact ${at + 1}`).needs(
      `otherFacts.${at}.value`,
      ...claimsIn(`${name} ${value}`, by)
    )
  )

/** What the parcel holds. What it doesn't hold is no part of the product, so nobody reads a claim there. */
const judgeIncluded = (product: Product, by: Backing): Finding[] => [
  ...ask(product, "needs", "included", ({ included }) => !included?.length && MISSING),
  ...formsWith(product, "included").flatMap(({ holds, formAt }) =>
    (holds.included ?? []).flatMap(({ item, note }, at) => {
      const { needs } = formAt(`Item ${at + 1}`)
      return [
        ...needs(`included.${at}.item`, ...claimsIn(item, by)),
        ...needs(`included.${at}.note`, ...claimsIn(note, by)),
      ]
    })
  ),
]

/** What a product's stock nature asks for besides (CAT-3). */
function judgeNature(product: Product, by: Backing): Finding[] {
  const { id, stockNature, assortedNote, daysToMake } = product
  const { needs } = formOf("products", id)
  switch (stockNature ?? null) {
    case "small_batch":
    case "one_of_a_kind":
      return []
    case "assorted":
      return needs("assortedNote", wordsProblem(assortedNote), ...claimsIn(assortedNote, by))
    case "made_to_order":
      return [
        ...needs("daysToMake.from", daysToMake?.from == null && MISSING),
        ...needs("daysToMake.to", daysToMake?.to == null && MISSING),
      ]
    case null:
      return needs("stockNature", MISSING)
  }
}

const SINGLE = "and one of a kind is a single piece"

/** What a shopper buys: the product itself, or each of its options that is published, with its price, count and SKU. */
function judgeSold(product: Product, by: Backing): Finding[] {
  const { craft, itemType, enableVariants, stockNature } = product
  const isSingle = stockNature === "one_of_a_kind"
  // A draft's word may change until it is published, and the craft is asked for by itself then.
  const isChosen = isRead(craft) && choiceProblem(craft) === null
  const start = skuStart(isChosen ? craft : null, isRead(itemType) ? itemType : null)
  const judge = (
    { needs }: ReturnType<typeof formOf>,
    { inventory, priceInINR, sku }: Pick<Partial<Product>, "inventory" | "priceInINR" | "sku">
  ) => [
    ...needs("inventory", isSingle && (inventory ?? 0) > 1 && `${inventory}, ${SINGLE}`),
    ...needs("priceInINR", priceProblem(priceInINR)),
    ...needs("sku", skuWords(sku, start)),
  ]
  const own = formOf("products", product.id)
  if (!enableVariants) return judge(own, product)

  const all = (product.variants?.docs ?? []).filter(isRead)
  const published = optionsOf(product)
  const hasKind = Boolean(product.variantTypes?.some(isRead))
  if (published.length === 0)
    return hasKind
      ? own.needs("variants", all.length === 0 ? MISSING : "none is published")
      : own.needs("variantTypes", MISSING)
  const each = all.flatMap((option) => {
    const form = formOfOption(option, product)
    if (!published.includes(option))
      return form.notes("options", "a draft, so shoppers don’t see it")
    const choice = choiceOf(option, product)
    return [
      // A shopper chooses it by its value of the product's kind of choice. One that was deleted, or is of another kind,
      // is none.
      ...form.needs("options", hasKind && choice.length === 0 && MISSING),
      // Its words stand in the value and in the kind, and the product's form leads to both.
      ...formOf("products", product.id, nameOf(option, product)).needs(
        "variantTypes",
        ...choice.flatMap(({ term, words }) => claimsIn(`${term} ${words}`, by))
      ),
      ...judge(form, option),
    ]
  })
  const many = published.length > 1 && `${published.length} are published, ${SINGLE}`
  return [
    ...own.needs("variantTypes", !hasKind && MISSING),
    ...own.needs("variants", isSingle && many),
    ...each,
  ]
}

/** What is wrong with a SKU, in words (sku.ts). */
function skuWords(sku: string | null | undefined, start: string | null): string | null {
  const problem = skuProblem(sku, start)
  switch (problem) {
    case null:
      return null
    case "missing":
      return MISSING
    case "malformed":
      return `“${sku}” isn’t of the shape of KANTHA-SAR-001`
    case "misplaced":
      return `“${sku}” doesn’t start with ${start}, for its craft and its item type`
  }
}

/** What the invoice and the courier need of it. */
function judgeSelling(product: Product): Finding[] {
  const { needs } = formOf("products", product.id)
  const light = formsWith(product, "parcel.grams").flatMap(({ holds, formAt }) =>
    formAt().notes("parcel.grams", isVeryLight(holds.parcel?.grams) && VERY_LIGHT)
  )
  return [
    needs("gstClass", !product.gstClass && MISSING),
    needs("hsCode", wordsProblem(product.hsCode)),
    ...PARCEL.map((number) =>
      ask(product, "needs", `parcel.${number}`, ({ parcel }) => numberProblem(parcel?.[number]))
    ),
    light,
  ].flat()
}

/** Every finding, in the order of the form. */
function judge(product: Product): Finding[] {
  const { needs, notes } = formOf("products", product.id)
  const { makingMethod } = product
  const by = backingOf(product)
  const lacksLoom = by.claims.has("handwoven") && !by.hasLoom
  return [
    needs("title", wordsProblem(product.title), ...claimsIn(product.title, by)),
    needs("subtitle", ...claimsIn(product.subtitle, by)),
    notes("subtitle", !product.subtitle?.trim() && "none yet"),
    needs("description", ...claimsIn(product.description, by)),
    judgePhotographs(product, by),
    needs("district", wordsProblem(product.district), ...claimsIn(product.district, by)),
    needs("state", !product.state && MISSING),
    needs(
      "materials",
      !product.materials?.some(isRead) && MISSING,
      ...(product.materials ?? []).filter(isRead).flatMap(({ title }) => claimsIn(title, by))
    ),
    // Its loom is asked for by itself.
    needs(
      "makingMethod",
      ...(isRead(makingMethod) ? claimsIn(makingMethod.title, { ...by, hasLoom: true }) : [])
    ),
    judgeSizes(product, by),
    needs(
      "otherFacts",
      lacksLoom &&
        (loomsOf(product).length > 0
          ? "a power loom, and a handwoven product is woven on a handloom"
          : "no loom, which a handwoven product has to name, such as Loom: Pit loom")
    ),
    judgeFacts(product, by),
    judgeIncluded(product, by),
    needs("care", ...claimsIn(product.care, by, { isOfOtherThings: true })),
    judgeNature(product, by),
    notes("arrivedOn", !product.arrivedOn && "missing, so the product is in no arrival batch"),
    judgeSold(product, by),
    judgeSelling(product),
    needs("craft", choiceProblem(product.craft)),
    needs("itemType", choiceProblem(product.itemType) ?? codeProblem(product.itemType)),
    needs("slug", addressProblem(product.slug)),
  ].flat()
}

/** Whether shoppers can see a product as it is now, and why not. */
export function verdictOf(product: Product): Verdict {
  const findings = judge(product)
  const those = (hides: boolean) =>
    findings.filter((each) => each.hides === hides).map(({ hides: _, ...reason }) => reason)
  const needs = those(true)
  const state = product.deletedAt
    ? "trash"
    : product._status !== "published"
      ? "draft"
      : needs.length > 0
        ? "hidden"
        : "shown"
  return { state, isSold: offerOf(product).left <= 0, needs, notes: those(false) }
}
