import { describe, expect, it } from "vitest"

import type { Product, Variant } from "@/payload-types"

import {
  factsOf,
  heldBy,
  inheritedWords,
  netQuantity,
  offerOf,
  provenanceOf,
  shownPhotographs,
  stockLine,
} from "./product"
import { photo } from "./verdict.fixtures"

// The words that a product's page says of it. Those of the diary are the drawing's own (SoldPieceLaptop).

const named = (title: string, id = 1) => ({ id, title, updatedAt: "", createdAt: "" })
const DIARY = {
  materials: [named("Textile"), named("Paper", 2)],
  sizes: [
    { measure: "length", centimetres: 21 },
    { measure: "width", centimetres: 15 },
  ],
  included: [{ quantity: 1, item: "diary" }],
  notIncluded: ["pencils", "pencil sharpener", "vase", "notebooks", "binder clips", "paper clips"],
  care: "Keep the paper and cover dry.",
} satisfies Partial<Product>

describe("the facts of a product", () => {
  it("are its material, its sizes, what comes with it and its care, as the diary is drawn", () => {
    expect(factsOf(DIARY)).toEqual([
      { term: "Material", words: "Textile and paper" },
      { term: "Length", words: "21 cm" },
      { term: "Width", words: "15 cm" },
      {
        term: "What’s included",
        words:
          "One diary. Pencils, pencil sharpener, vase, notebooks, binder clips and paper clips not included.",
      },
      { term: "Care", words: "Keep the paper and cover dry." },
    ])
  })

  it("name the making method after the material, and the other facts after the sizes", () => {
    const facts = factsOf({
      ...DIARY,
      materials: [named("Bell metal")],
      makingMethod: named("Lost-wax cast"),
      otherFacts: [{ name: "Blouse piece", value: "Not included" }],
      included: [],
      notIncluded: [],
      care: null,
    })
    expect(facts.map(({ term, words }) => `${term}: ${words}`)).toEqual([
      "Material: Bell metal",
      "Making method: Lost-wax cast",
      "Length: 21 cm",
      "Width: 15 cm",
      "Blouse piece: Not included",
    ])
  })

  it("say of which part a size is, and count what comes with it in words up to ten", () => {
    const set = factsOf({
      sizes: [
        { measure: "length", centimetres: 40, of: "necklace" },
        { measure: "length", centimetres: 4.5, of: "earrings" },
      ],
      included: [
        { quantity: 1, item: "necklace", note: "with a hook" },
        { quantity: 2, item: "earrings" },
        { quantity: 11, item: "beads" },
      ],
    })
    expect(set).toEqual([
      { term: "Length", words: "necklace 40 cm" },
      { term: "Length", words: "earrings 4.5 cm" },
      {
        term: "What’s included",
        words: "One necklace (with a hook), two earrings and 11 beads.",
      },
    ])
  })

  // CAT-72: the first four are of any product, and the others of clothes.
  it("name what each measurement is of", () => {
    const measures = [
      ...(["length", "width", "height", "diameter"] as const),
      ...(["chest", "waist", "shoulder", "sleeve"] as const),
    ]
    const sizes = measures.map((measure, at) => ({ measure, centimetres: 40 + at }))
    expect(factsOf({ sizes }).map(({ term, words }) => `${term} ${words}`)).toEqual([
      ...["Length 40 cm", "Width 41 cm", "Height 42 cm", "Diameter 43 cm"],
      ...["Chest 44 cm", "Waist 45 cm", "Shoulder 46 cm", "Sleeve 47 cm"],
    ])
  })

  // PRD-37 brings the words for a size that is missing. The page never says "0 cm".
  it("leave out what nobody has filled in, and a size of 0", () => {
    expect(factsOf({})).toEqual([])
    const sizes = [{ measure: "height" as const, centimetres: 0 }, { measure: "width" as const }]
    expect(factsOf({ sizes, materials: [7], makingMethod: 7, care: " " })).toEqual([])
  })
})

// PRD-35: the product's own district, in place of the drawing's "a craft of".
it("a product is from its own district and state", () => {
  expect(provenanceOf({ district: "Birbhum", state: "in-wb" })).toBe("from Birbhum, West Bengal")
  expect(provenanceOf({ district: "Birbhum" })).toBe("from Birbhum")
  expect(provenanceOf({ state: "in-wb" })).toBe("from West Bengal")
  expect(provenanceOf({})).toBeNull()
})

it("the net quantity is how many pieces a shopper receives", () => {
  expect(netQuantity(DIARY)).toBe("1\u00a0piece")
  const set = [
    { quantity: 1, item: "necklace" },
    { quantity: 2, item: "earrings" },
  ]
  expect(netQuantity({ included: set })).toBe("3\u00a0pieces")
  expect(netQuantity({})).toBeNull()
})

// CAT-3: what each stock nature says of a product, by the tag and the count that the canvas gives it.
describe("the stock line", () => {
  const sold = { state: "sold", tag: "Sold out" }

  it("counts the last five of a small batch, and says no number of more", () => {
    const counted = (mark: string, words: string) => ({ state: "counted", count: { mark, words } })
    expect(stockLine("small_batch", 1)).toEqual(counted("few", "1 left in this batch"))
    expect(stockLine("small_batch", 5)).toEqual(counted("few", "5 left in this batch"))
    expect(stockLine("small_batch", 6)).toEqual(counted("plenty", "In stock"))
    expect(stockLine("small_batch", 0)).toEqual(sold)
  })

  it("names an assorted design, and counts its last five too", () => {
    const assorted = (mark: string, words: string) => ({
      state: "assorted",
      tag: "Assorted design",
      count: { mark, words },
    })
    expect(stockLine("assorted", 1)).toEqual(assorted("few", "1 left in this batch"))
    expect(stockLine("assorted", 5)).toEqual(assorted("few", "5 left in this batch"))
    expect(stockLine("assorted", 6)).toEqual(assorted("plenty", "In stock"))
    expect(stockLine("assorted", 0)).toEqual(sold)
  })

  it("says that a product is the only one, and never a count of it", () => {
    expect(stockLine("one_of_a_kind", 1)).toEqual({
      state: "one",
      tag: "One of a kind",
      means: "The piece in the photos is the one you get.",
    })
    expect(stockLine("one_of_a_kind", 0)).toEqual(sold)
  })

  it("says that a product is made once it is ordered, until the store takes no more orders", () => {
    expect(stockLine("made_to_order", 3)).toEqual({
      state: "made",
      tag: "Made to order",
      means: "Made after you order.",
    })
    expect(stockLine("made_to_order", 0)).toEqual(sold)
  })

  it("says no more than in stock or sold out of one that nobody has given a nature", () => {
    const inStock = { mark: "plenty", words: "In stock" }
    expect(stockLine(null, 2)).toEqual({ state: "counted", count: inStock })
    expect(stockLine(undefined, 0)).toEqual(sold)
  })
})

// CAT-5: a product or an option has the one price that a shopper pays.
describe("what a shopper can buy of a product", () => {
  const option = (id: number, more: Partial<Variant>): Variant => ({
    id,
    product: 1,
    options: [id],
    priceInINR: 330000,
    inventory: 1,
    sku: `KANTHA-SAR-00${id}`,
    _status: "published",
    updatedAt: "",
    createdAt: "",
    ...more,
  })
  const own = { priceInINR: 75000, inventory: 3, sku: "KANTHA-DIA-001" }

  it("is the product itself while it has no options", () => {
    expect(offerOf(own)).toEqual({ price: 75000, left: 3, sku: "KANTHA-DIA-001" })
    expect(offerOf({})).toEqual({ price: null, left: 0, sku: null })
  })

  it("is the first of its options that is left, whatever the product holds itself", () => {
    const docs = [
      option(4, {}),
      option(2, { inventory: 0 }),
      option(3, { priceInINR: 380000 }),
      option(1, { _status: "draft" }),
    ]
    const asked = { ...own, enableVariants: true }
    expect(offerOf({ ...asked, variants: { docs } })).toEqual({
      price: 380000,
      left: 1,
      sku: "KANTHA-SAR-003",
    })
    expect(offerOf({ ...asked, variants: { docs: [docs[1]!] } })).toMatchObject({ left: 0 })
    expect(offerOf({ ...asked, variants: { docs: [] } })).toEqual({
      price: null,
      left: 0,
      sku: null,
    })
  })

  // CAT-8: a price of 0 counts as missing. A draft may hold one that the store would refuse.
  it("has no price while there is none that a shopper could pay", () => {
    for (const priceInINR of [0, null, -100, 149999.9])
      expect(offerOf({ ...own, priceInINR }).price, String(priceInINR)).toBeNull()
  })
})

// CAT-70: a saree that is sold with its blouse piece or without, and a basket in two sizes.
describe("what holds for an option", () => {
  const parcel = { grams: 450, length: 30, width: 20, height: 5 }
  const saree = {
    sizes: [{ measure: "length" as const, centimetres: 550 }],
    included: [{ quantity: 1, item: "saree" }],
    notIncluded: ["blouse piece"],
    parcel,
  }
  const nothing = { sizes: null, included: null, notIncluded: null, parcel: {} }

  it("is the product's wherever its own field is empty", () => {
    expect(heldBy({}, saree)).toEqual(saree)
    expect(heldBy({ sizes: [], included: [], notIncluded: [], parcel: {} }, saree)).toEqual(saree)
    expect(heldBy({}, {})).toEqual({
      ...nothing,
      parcel: { grams: null, length: null, width: null, height: null },
    })
  })

  it("is its own measurements as one list, and never a list made of both", () => {
    const sizes = [{ measure: "width" as const, centimetres: 110 }]
    expect(heldBy({ sizes }, saree)).toEqual({ ...saree, sizes })
  })

  it("is each number of its parcel by itself, a 0 that somebody typed too", () => {
    expect(heldBy({ parcel: { grams: 620, width: null } }, saree).parcel).toEqual({
      ...{ grams: 620, length: 30, width: 20, height: 5 },
    })
    const none = { grams: 0, length: 0, width: 0, height: 0 }
    expect(heldBy({ parcel: none }, saree).parcel).toEqual(none)
  })

  it("is what it includes together with what it doesn't, or both of the product's", () => {
    const included = [...saree.included, { quantity: 1, item: "blouse piece" }]
    expect(heldBy({ included }, saree)).toEqual({ ...saree, included, notIncluded: null })
    const notIncluded = ["fall"]
    expect(heldBy({ notIncluded }, saree)).toEqual({ ...saree, included: null, notIncluded })
  })
})

// CAT-71: what an option's form says under each of its empty fields, after "The product's: ".
describe("what a product has for an option that leaves a field to it", () => {
  it("is said in the units of the form, and in the words of the page", () => {
    const basket = {
      sizes: [
        { measure: "diameter" as const, centimetres: 26 },
        { measure: "height" as const, centimetres: 9.5, of: "lid" },
      ],
      included: [
        { quantity: 1, item: "basket" },
        { quantity: 1, item: "lid", note: "of cane" },
      ],
      notIncluded: ["cloth", "fruit"],
      parcel: { grams: 450, length: 30, width: 20.5, height: 5 },
    }
    expect(inheritedWords(basket)).toEqual({
      sizes: "Diameter 26 cm, Height lid 9.5 cm",
      included: "One basket and one lid (of cane).",
      notIncluded: "cloth and fruit",
      ...{ "parcel.grams": "450 g", "parcel.length": "30 cm" },
      ...{ "parcel.width": "20.5 cm", "parcel.height": "5 cm" },
    })
  })

  it("is nothing where the product has none either, or a 0", () => {
    const none = {
      ...{ sizes: null, included: null, notIncluded: null },
      ...{ "parcel.grams": null, "parcel.length": null },
      ...{ "parcel.width": null, "parcel.height": null },
    }
    expect(inheritedWords({})).toEqual(none)
    const sizes = [{ measure: "height" as const, centimetres: 0 }]
    expect(inheritedWords({ sizes, included: [], notIncluded: [], parcel: { grams: 0 } })).toEqual(
      none
    )
  })
})

// PRD-40, as far as it holds before ticket #16: the page shows the first option that is left.
describe("the facts of a product with options", () => {
  const at = { updatedAt: "", createdAt: "" }
  const kind = (label: string, id = 1) => ({ id, label, name: label.toLowerCase(), ...at })
  const option = (id: number, label: string, more: Partial<Variant> = {}): Variant => ({
    ...{ id, product: 1, inventory: 1, _status: "published", ...at },
    options: [{ id, variantType: 1, label, value: label, ...at }],
    ...more,
  })
  const inTwo = (choice: string, ...docs: Variant[]) => ({
    ...{ enableVariants: true, variantTypes: [kind(choice)], variants: { docs } },
    sizes: [{ measure: "length" as const, centimetres: 550 }],
    included: [{ quantity: 1, item: "saree" }],
    notIncluded: ["blouse piece"],
  })
  const lines = (product: Parameters<typeof factsOf>[0]) =>
    factsOf(product).map(({ term, words }) => `${term}: ${words}`)
  const both = [
    { quantity: 1, item: "saree" },
    { quantity: 1, item: "blouse piece" },
  ]

  it("are those of the option that is shown, and the product's where it has none", () => {
    const sold = option(1, "Not included", { inventory: 0 })
    const saree = inTwo("Blouse piece", sold, option(2, "Included", { included: both }))
    expect(lines(saree)).toEqual([
      "Length: 550 cm",
      "Blouse piece: Included",
      "What’s included: One saree and one blouse piece.",
    ])
    expect(netQuantity(saree)).toBe("2\u00a0pieces")
    // Once both have sold, the first is shown again.
    const gone = inTwo("Blouse piece", sold, option(2, "Included", { inventory: 0 }))
    expect(lines(gone)).toEqual([
      "Length: 550 cm",
      "Blouse piece: Not included",
      "What’s included: One saree. Blouse piece not included.",
    ])
    expect(netQuantity(gone)).toBe("1\u00a0piece")
  })

  it("have its own measurements in the place of the product's, each once", () => {
    const sizes = [
      { measure: "diameter" as const, centimetres: 20 },
      { measure: "height" as const, centimetres: 18 },
    ]
    expect(lines(inTwo("Size", option(1, "Small", { sizes }), option(2, "Large")))).toEqual([
      "Diameter: 20 cm",
      "Height: 18 cm",
      "Size: Small",
      "What’s included: One saree. Blouse piece not included.",
    ])
  })

  it("say what is chosen in the place of a typed fact of the same name", () => {
    const otherFacts = [
      { name: "Pattern", value: "Stripes" },
      { name: "blouse piece ", value: "Included, unstitched" },
    ]
    const saree = { ...inTwo("Blouse piece", option(1, "Not included")), otherFacts }
    expect(lines(saree)).toEqual([
      "Length: 550 cm",
      "Blouse piece: Not included",
      "Pattern: Stripes",
      "What’s included: One saree. Blouse piece not included.",
    ])
    expect(lines({ ...saree, enableVariants: false })).toContain(
      "blouse piece : Included, unstitched"
    )
  })

  it("leave out a choice that was deleted, and one that the product isn't sold by any more", () => {
    const saree = inTwo("Size", option(1, "Small", { options: [1] }))
    expect(lines(saree)).toHaveLength(2)
    const left = { id: 4, variantType: 2, label: "Red", value: "red", ...at }
    expect(lines(inTwo("Size", option(1, "Small", { options: [left] })))).toHaveLength(2)
  })
})

// CAT-9
it("a photograph shows while it has its words, in its place among the others", () => {
  const photographs = [photo(1, "The front"), photo(2, " "), 3, photo(4, "The back")].map(
    (image) => ({ image })
  )
  const numbers = shownPhotographs({ photographs }).map(({ image }) => image.id)
  expect(numbers).toEqual([1, 4])
  expect(shownPhotographs({ photographs: null })).toEqual([])
})
