import { describe, expect, it } from "vitest"

import type { Product, Variant } from "@/payload-types"

import { factsOf, netQuantity, offerOf, provenanceOf, shownPhotographs, stockLine } from "./product"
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

// CAT-9
it("a photograph shows while it has its words, in its place among the others", () => {
  const photographs = [photo(1, "The front"), photo(2, " "), 3, photo(4, "The back")].map(
    (image) => ({ image })
  )
  const numbers = shownPhotographs({ photographs }).map(({ image }) => image.id)
  expect(numbers).toEqual([1, 4])
  expect(shownPhotographs({ photographs: null })).toEqual([])
})
