import { describe, expect, it } from "vitest"

import type { Craft, Product } from "@/payload-types"

import { verdictOf, type Reason } from "./verdict"
import { material, option, photo, whole, withOptions } from "./verdict.fixtures"

// The rules that decide whether shoppers see a product (CAT-7), from the old store's publishable.test.ts. Each case
// breaks a product that is whole, and reads the reason: the field that it leads to, and its words.

/** A reason as `[the field, its words]`, and the thing that it is of when that isn't the product itself. */
const short = ({ of, row, at, says }: Reason) => [
  of ? `${[of, row].filter(Boolean).join(", ")}: ${at.path}` : at.path,
  says,
]
const needsOf = (more: Partial<Product>) => verdictOf({ ...whole, ...more }).needs.map(short)
const notesOf = (more: Partial<Product>) => verdictOf({ ...whole, ...more }).notes.map(short)
const ZERO = "0, which counts as missing"

describe("a product that holds all it needs", () => {
  it("is shown, with nothing to need and nothing to note", () => {
    expect(verdictOf(whole)).toEqual({ state: "shown", isSold: false, needs: [], notes: [] })
  })

  it("is shown once it has sold too, and says so", () => {
    expect(verdictOf({ ...whole, inventory: 0 })).toMatchObject({ state: "shown", isSold: true })
    expect(verdictOf(withOptions(option(1, "Small", { inventory: 0 })))).toMatchObject({
      state: "shown",
      isSold: true,
    })
  })

  it("is hidden while it is a draft or in the trash, and is told what it needs there too", () => {
    expect(verdictOf({ ...whole, _status: "draft" })).toMatchObject({ state: "draft", needs: [] })
    const thrown = { ...whole, deletedAt: whole.updatedAt, hsCode: null }
    expect(verdictOf(thrown)).toMatchObject({ state: "trash", needs: [{ at: { path: "hsCode" } }] })
  })
})

// CAT-7
describe("what a shopper has to see", () => {
  it.each<[string, Partial<Product>]>([
    ["title", { title: " " }],
    ["slug", { slug: "" }],
    ["photographs", { photographs: [] }],
    ["district", { district: " " }],
    ["state", { state: null }],
    ["materials", { materials: [] }],
    ["included", { included: null }],
    ["stockNature", { stockNature: null }],
    ["priceInINR", { priceInINR: null }],
    ["sku", { sku: null }],
    ["gstClass", { gstClass: null }],
    ["hsCode", { hsCode: " " }],
    ["parcel.grams", { parcel: { ...whole.parcel!, grams: null } }],
    ["parcel.length", { parcel: { ...whole.parcel!, length: null } }],
    ["parcel.width", { parcel: { ...whole.parcel!, width: null } }],
    ["parcel.height", { parcel: { ...whole.parcel!, height: null } }],
    ["craft", { craft: null }],
    ["itemType", { itemType: null }],
  ])("hides a product without its %s, and says that it is missing", (path, more) => {
    expect(verdictOf({ ...whole, ...more }).state).toBe("hidden")
    expect(needsOf(more)).toEqual([[path, "missing"]])
  })

  it("names everything that is missing, and not the first alone, in the order of the form", () => {
    const { id, slug, title, createdAt, updatedAt } = whole
    const bare: Product = { id, slug, title, createdAt, updatedAt, _status: "published" }
    expect(verdictOf(bare).needs.map(({ at }) => at.path)).toEqual([
      "photographs",
      "district",
      "state",
      "materials",
      "included",
      "stockNature",
      "priceInINR",
      "sku",
      "gstClass",
      "hsCode",
      "parcel.grams",
      "parcel.length",
      "parcel.width",
      "parcel.height",
      "craft",
      "itemType",
    ])
  })

  // CAT-11: one that was deleted, or that no shopper may read, comes as a bare number.
  it("takes what the store no longer holds, or hasn't published, for missing", () => {
    expect(needsOf({ craft: 9, materials: [9] })).toEqual([
      ["materials", "missing"],
      ["craft", "missing"],
    ])
    const draft = { ...(whole.craft as Craft), _status: "draft" as const }
    expect(needsOf({ craft: draft })).toEqual([["craft", "Kantha isn’t published"]])
  })

  it("doesn't hold a SKU to the word of a craft that is a draft, which may still change", () => {
    const craft = { ...(whole.craft as Craft), _status: "draft" as const }
    for (const skuWord of ["", "KANTHAWORK"])
      expect(needsOf({ craft: { ...craft, skuWord } })).toEqual([
        ["craft", "Kantha isn’t published"],
      ])
  })
})

// CAT-8
describe("a 0", () => {
  it.each<[string, Partial<Product>]>([
    ["priceInINR", { priceInINR: 0 }],
    ["parcel.grams", { parcel: { ...whole.parcel!, grams: 0 } }],
    ["parcel.length", { parcel: { ...whole.parcel!, length: 0 } }],
    ["parcel.width", { parcel: { ...whole.parcel!, width: 0 } }],
    ["parcel.height", { parcel: { ...whole.parcel!, height: 0 } }],
  ])("counts as missing for %s, and hides the product", (path, more) => {
    expect(needsOf(more)).toEqual([[path, ZERO]])
  })

  it("hides nothing for a size of the product's own, and the form notes it", () => {
    const sizes: Product["sizes"] = [
      { measure: "length", centimetres: 550 },
      { measure: "width", centimetres: 0 },
      { measure: "height", centimetres: null },
    ]
    expect(needsOf({ sizes })).toEqual([])
    expect(notesOf({ sizes })).toEqual([
      ["Measurement 2: sizes.1.centimetres", ZERO],
      ["Measurement 3: sizes.2.centimetres", "missing"],
    ])
  })

  it("hides nothing for a product without any size, and the form notes that", () => {
    for (const sizes of [null, []]) {
      expect(needsOf({ sizes })).toEqual([])
      expect(notesOf({ sizes })).toEqual([["sizes", "missing"]])
    }
  })

  // CAT-51: a draft may hold what Publish refuses, and the form says why beside what it shows.
  it("is said of no amount below it, which has words of its own", () => {
    expect(needsOf({ priceInINR: -50000 })).toEqual([
      ["priceInINR", "An amount can’t be less than ₹0."],
    ])
  })

  // CAT-51, and the store owner's 1,499.50.
  it("is no price with paise, which hides nothing", () => {
    expect(needsOf({ priceInINR: 149950 })).toEqual([])
  })
})

// CAT-9
describe("a photograph", () => {
  const withAlts = (...alts: string[]) => ({
    photographs: alts.map((alt, at) => ({ image: photo(at + 1, alt), shows: "detail" as const })),
  })

  it("without its words is left out by itself, and the product stays on sale with another", () => {
    const more = withAlts("The saree", "", "  ", "Its border", "Its end")
    expect(verdictOf({ ...whole, ...more }).state).toBe("shown")
    expect(notesOf(more)).toEqual([
      ["Photograph 2 (photo-2.webp): alt", "missing, so shoppers don’t see this photograph"],
      ["Photograph 3 (photo-3.webp): alt", "missing, so shoppers don’t see this photograph"],
    ])
  })

  it("is what hides the product once none of them has its words", () => {
    expect(needsOf(withAlts("", " "))).toEqual([
      ["Photograph 1 (photo-1.webp): alt", "missing, and no photograph has its words"],
      ["Photograph 2 (photo-2.webp): alt", "missing, and no photograph has its words"],
    ])
  })

  it("leads to its own form, by its number there", () => {
    const { needs } = verdictOf({ ...whole, ...withAlts("") })
    expect(needs[0]?.at).toEqual({ list: "media", id: 1, path: "alt" })
  })

  it("that is deleted leaves its place empty, which hides the product only when it was the last", () => {
    const gone = { image: 9 }
    expect(needsOf({ photographs: [gone] })).toEqual([
      ["Photograph 1: photographs.0.image", "missing"],
    ])
    const more = { photographs: [...whole.photographs!, gone] }
    expect(needsOf(more)).toEqual([])
    expect(notesOf(more)).toEqual([["Photograph 4: photographs.3.image", "missing"]])
  })
})

describe("a stock nature", () => {
  it("asks for the note of an assorted design, and both days of a product made to order", () => {
    expect(needsOf({ stockNature: "assorted" })).toEqual([["assortedNote", "missing"]])
    expect(needsOf({ stockNature: "assorted", assortedNote: "We choose." })).toEqual([])
    expect(needsOf({ stockNature: "made_to_order" })).toEqual([
      ["daysToMake.from", "missing"],
      ["daysToMake.to", "missing"],
    ])
    expect(needsOf({ stockNature: "made_to_order", daysToMake: { from: 0, to: 28 } })).toEqual([])
  })

  it("one of a kind is a single piece: one at most in stock, and one option at most", () => {
    const stockNature = "one_of_a_kind"
    expect(needsOf({ stockNature, inventory: 1 })).toEqual([])
    expect(needsOf({ stockNature, inventory: 0 }), "once it has sold").toEqual([])
    expect(needsOf({ stockNature, inventory: 3 })).toEqual([
      ["inventory", "3, and one of a kind is a single piece"],
    ])
    const two = withOptions(
      option(1, "Small", { inventory: 1 }),
      option(2, "Large", { inventory: 0 })
    )
    expect(verdictOf({ ...two, stockNature }).needs.map(short)).toEqual([
      ["variants", "2 are published, and one of a kind is a single piece"],
    ])
  })
})

describe("a SKU and an address", () => {
  it("say the shape that they need", () => {
    expect(needsOf({ sku: "KANTHA-SAR-1" })).toEqual([
      ["sku", "“KANTHA-SAR-1” isn’t of the shape of KANTHA-SAR-001"],
    ])
    expect(needsOf({ sku: "DOKRA-SAR-001" })).toEqual([
      ["sku", "“DOKRA-SAR-001” doesn’t start with KANTHA-SAR, for its craft and its item type"],
    ])
    expect(needsOf({ slug: "papier-mâché" })[0]?.[1]).toContain("Type papier-mache.")
  })
})

// CAT-7, CAT-11 and CAT-12
describe("an option", () => {
  it("is held to its own price and SKU, and the product to neither", () => {
    expect(verdictOf(withOptions(option(1, "Small"), option(2, "Large"))).state).toBe("shown")
    const { needs } = verdictOf(
      withOptions(option(1, "Small", { priceInINR: 0 }), option(2, "Large", { sku: null }))
    )
    expect(needs.map(short)).toEqual([
      ["Option Small: priceInINR", ZERO],
      ["Option Large: sku", "missing"],
    ])
    expect(needs[0]?.at).toEqual({ list: "variants", id: 1, path: "priceInINR" })
  })

  it("that is a draft counts for nothing, and the form notes it", () => {
    const { state, notes } = verdictOf(
      withOptions(option(1, "Small"), option(2, "Large", { _status: "draft", priceInINR: null }))
    )
    expect(state).toBe("shown")
    expect(notes.map(short)).toEqual([
      ["Option Large: options", "a draft, so shoppers don’t see it"],
    ])
  })

  it("is asked for once the product is sold as options, and one that is published", () => {
    expect(verdictOf(withOptions()).needs.map(short)).toEqual([["variants", "missing"]])
    const draft = option(1, "Small", { _status: "draft" })
    expect(verdictOf(withOptions(draft)).needs.map(short)).toEqual([
      ["variants", "none is published"],
    ])
  })

  it("is named as its values are now, whatever its own title still says", () => {
    const renamed = option(1, "Smallest", { title: "Indigo Kantha saree — Small", sku: null })
    expect(verdictOf(withOptions(renamed)).needs[0]?.of).toBe("Option Smallest")
  })

  it("whose value was deleted has no name to choose it by, which hides the product", () => {
    const nameless = option(1, "Small", { options: [] })
    expect(verdictOf(withOptions(nameless)).needs.map(short)).toEqual([
      ["Option Indigo Kantha saree — Small: options", "missing"],
    ])
  })
})

// CAT-70 and CAT-71
describe("what an option leaves to its product", () => {
  const parcel = { grams: 400, length: 30, width: 20, height: 5 }
  const NEITHER = "missing, and the product has none either"
  const judged = (own: Partial<Product>, ...docs: Parameters<typeof withOptions>) => {
    const { state, needs, notes } = verdictOf({ ...withOptions(...docs), ...own })
    return { state, needs: needs.map(short), notes: notes.map(short) }
  }
  const fine = { state: "shown", needs: [], notes: [] }

  it("is asked of neither while one of the two has it", () => {
    const own = { parcel, sizes: whole.sizes!, included: whole.included! }
    const bare = { parcel: {}, sizes: null, included: null }
    expect(judged({}, option(1, "Small"), option(2, "Large"))).toEqual(fine)
    expect(judged(bare, option(1, "Small", own), option(2, "Large", own))).toEqual(fine)
  })

  it("hides the product where both lack it, and the reason names the option and leads to its form", () => {
    const some = { grams: 620, length: null, width: 20 }
    const own = option(1, "Small", { parcel: { length: 30 }, included: whole.included! })
    expect(judged({ parcel: some, included: null }, own, option(2, "Large"))).toMatchObject({
      state: "hidden",
      needs: [
        ["Option Large: included", NEITHER],
        ["Option Large: parcel.length", NEITHER],
        ["Option Small: parcel.height", NEITHER],
        ["Option Large: parcel.height", NEITHER],
      ],
    })
    const { needs } = verdictOf({ ...withOptions(option(2, "Large")), included: null })
    expect(needs[0]?.at).toEqual({ list: "variants", id: 2, path: "included" })
  })

  // CAT-8
  it("is never a 0, which counts as missing in either form", () => {
    const none = { grams: 0, length: 0, width: 0, height: 0 }
    expect(judged({}, option(1, "Small", { parcel: none }))).toMatchObject({
      state: "hidden",
      needs: [
        ["Option Small: parcel.grams", ZERO],
        ["Option Small: parcel.length", ZERO],
        ["Option Small: parcel.width", ZERO],
        ["Option Small: parcel.height", ZERO],
      ],
    })
    const weightless = { parcel: { ...parcel, grams: 0 } }
    expect(judged(weightless, option(1, "Small")).needs).toEqual([
      ["Option Small: parcel.grams", NEITHER],
    ])
    expect(judged(weightless, option(1, "Small", { parcel: { grams: 300 } }))).toEqual(fine)
  })

  it("is what's included together with what isn't", () => {
    expect(judged({}, option(1, "Without", { notIncluded: ["fall"] })).needs).toEqual([
      ["Option Without: included", "missing"],
    ])
  })

  // CAT-14
  it("has its weight looked at where somebody typed it", () => {
    const light = "This is very light. Is the weight in grams?"
    const own = option(1, "Small", { parcel: { grams: 0.4 } })
    expect(judged({}, own, option(2, "Large")).notes).toEqual([
      ["Option Small: parcel.grams", light],
    ])
    const ofProduct = { parcel: { ...parcel, grams: 5 } }
    expect(judged(ofProduct, own).notes).toEqual([["Option Small: parcel.grams", light]])
    expect(judged(ofProduct, option(1, "Small"), option(2, "Large")).notes).toEqual([
      ["parcel.grams", light],
    ])
  })

  it("is asked about where some options have measurements of their own and others don't", () => {
    const sizes = [{ measure: "diameter" as const, centimetres: 26 }]
    const large = option(2, "Large", { sizes })
    expect(judged({}, option(1, "Small"), large, option(3, "Tiny"))).toEqual({
      ...fine,
      notes: ["Small", "Tiny"].map((label) => [
        `Option ${label}: sizes`,
        "the product’s, while another option has its own. Are they right for this one too?",
      ]),
    })
    expect(judged({}, option(1, "Small", { sizes }), large)).toEqual(fine)
    // A size that is 0 or has no number is none to ask about: nothing of the product's holds for the other.
    for (const centimetres of [0, null])
      expect(
        judged(
          { sizes: [{ measure: "length", centimetres }] },
          option(1, "Small"),
          large
        ).notes.filter(([path]) => path === "Option Small: sizes")
      ).toEqual([])
    // No option that shoppers can't see is compared with another.
    expect(judged({}, option(1, "Small"), { ...large, _status: "draft" }).notes).toEqual([
      ["Option Large: options", "a draft, so shoppers don’t see it"],
    ])
  })

  it("hides nothing for a measurement that is missing or 0, and the form notes it", () => {
    const sizes = [{ measure: "diameter" as const, centimetres: 0 }]
    const small = option(1, "Small", { sizes })
    expect(judged({ sizes: null }, small, option(2, "Large"))).toEqual({
      ...fine,
      notes: [
        ["Option Large: sizes", NEITHER],
        ["Option Small, Measurement 1: sizes.0.centimetres", ZERO],
      ],
    })
  })

  // CAT-54
  it("claims only what the product's facts back, in each of its words", () => {
    const own = {
      sizes: [{ measure: "length" as const, centimetres: 30, of: "bamboo lid" }],
      included: [{ quantity: 1, item: "basket", note: "of pure silk" }],
    }
    // The name of the choice is read with it, as in "Blouse piece: Included".
    const values = option(2, "Brass clasp").options
    expect(judged({}, option(1, "Small", own), option(2, "Large", { options: values }))).toEqual({
      state: "hidden",
      needs: [
        [
          "Option Small, Measurement 1: sizes.0.of",
          "says “bamboo”, which needs the material bamboo",
        ],
        ["Option Small, Item 1: included.0.note", "says “pure silk”, which needs a silk material"],
        ["Option Brass clasp: variantTypes", "says “Brass”, which needs the material brass"],
      ],
      notes: [
        [
          "Option Brass clasp: sizes",
          "the product’s, while another option has its own. Are they right for this one too?",
        ],
      ],
    })
  })

  // Its words stand in the value or in the kind, which the product's form leads to, and the option's doesn't.
  it("leads to the product's form for a claim in its name", () => {
    const { needs } = verdictOf(withOptions(option(3, "Brass clasp")))
    expect(needs.map(({ of, at }) => [of, at])).toEqual([
      ["Option Brass clasp", { list: "products", id: 7, path: "variantTypes" }],
    ])
  })

  it("is read no more in the product once every option has its own", () => {
    const claiming = {
      sizes: [{ measure: "length" as const, centimetres: 30, of: "bamboo lid" }],
      included: [{ quantity: 1, item: "silk saree" }],
    }
    const own = { sizes: whole.sizes!, included: whole.included! }
    expect(judged(claiming, option(1, "Small", own))).toEqual(fine)
    expect(judged(claiming, option(1, "Small", own), option(2, "Large")).needs).toEqual([
      ["Measurement 1: sizes.0.of", "says “bamboo”, which needs the material bamboo"],
      ["Item 1: included.0.item", "says “silk”, which needs a silk material"],
    ])
  })

  // It may still have them itself: nobody knows before there is one.
  it("is asked of the product until an option is published", () => {
    expect(judged({ included: null, parcel: {} }).needs.map(([path]) => path)).toEqual([
      ...["included", "variants"],
      ...["parcel.grams", "parcel.length", "parcel.width", "parcel.height"],
    ])
  })
})

// CAT-69 and PRD-40: a shopper chooses an option by its value of the product's kind of choice, such as Size.
describe("the kind of choice that the options of a product differ in", () => {
  const at = { createdAt: "", updatedAt: "" }
  const piece = { id: 2, label: "Blouse piece", name: "piece", ...at }
  const included = { id: 9, variantType: 2, label: "Included", value: "included", ...at }
  const small = option(1, "Small")
  const needs = (variantTypes: Product["variantTypes"], ...docs: Parameters<typeof withOptions>) =>
    verdictOf({ ...withOptions(...docs), variantTypes: variantTypes ?? null }).needs

  it("is missing where the field is empty or the kind was deleted, and the options say nothing of it", () => {
    for (const kinds of [null, [], [7]]) {
      expect(needs(kinds, small).map(short)).toEqual([["variantTypes", "missing"]])
      // The list of its options isn't on the form before there is one, so no reason leads there.
      expect(needs(kinds).map(short)).toEqual([["variantTypes", "missing"]])
    }
    expect(needs([], small)[0]?.at).toEqual({ list: "products", id: 7, path: "variantTypes" })
  })

  it("hides the product while an option has no value of it, and the reason names that one", () => {
    const wrong = needs([piece], small, option(2, "Large", { options: [included] }))
    expect(wrong.map(short)).toEqual([["Option Small: options", "missing"]])
    expect(wrong[0]?.at).toEqual({ list: "variants", id: 1, path: "options" })
  })

  it("names an option by its value of it, and by none of a kind that the product had before", () => {
    const both = option(1, "Small", { options: [...small.options, included], sku: null })
    expect(needs([piece], both).map(short)).toEqual([["Option Included: sku", "missing"]])
  })
})

describe("a claim", () => {
  it("that no fact backs hides the product, wherever shoppers would read it", () => {
    const photographs = [{ image: photo(1, "A handmade saree") }, ...whole.photographs!.slice(1)]
    const more = {
      title: "Silk saree",
      subtitle: "A rare find",
      description: "A handloom saree.",
      photographs,
    }
    expect(needsOf(more)).toEqual([
      ["title", "says “Silk”, which needs a silk material"],
      ["subtitle", "says “rare”, which is never allowed in a product’s words"],
      [
        "description",
        "says “handloom”, which needs a making method that is handwoven, and its loom among the other facts",
      ],
      ["Photograph 1 (photo-1.webp): alt", "says “handmade”, which needs a making method by hand"],
    ])
  })

  it("stands once a material, the making method, a loom or a dye backs it", () => {
    const makingMethod = {
      ...material("Handwoven"),
      claims: ["handwoven" as const],
    }
    const description = "A handloom saree of cotton, handmade, with natural dyes."
    expect(needsOf({ description })).toHaveLength(3)
    const otherFacts = [
      { name: " loom", value: "Pit loom" },
      { name: "Dyes", value: "Indigo" },
    ]
    expect(needsOf({ description, makingMethod, otherFacts })).toEqual([])
  })

  // CAT-54
  it("is found in the facts' own values too, each by its row", () => {
    const more = {
      stockNature: "assorted" as const,
      assortedNote: "Each one is an antique.",
      sizes: [{ measure: "length" as const, centimetres: 30, of: "each bamboo tray" }],
      otherFacts: [
        { name: "Pattern", value: "Bamboo motif" },
        { name: "Seal", value: "Silk Mark certified" },
      ],
      included: [
        { quantity: 1, item: "saree" },
        { quantity: 1, item: "blouse piece", note: "of pure silk" },
      ],
      care: "Naturally dyed: wash it alone.",
    }
    expect(needsOf(more)).toEqual([
      ["Measurement 1: sizes.0.of", "says “bamboo”, which needs the material bamboo"],
      [
        "Fact 2: otherFacts.1.value",
        "says “Silk Mark”, which needs a certification with its number, which no product can record yet",
      ],
      [
        "Fact 2: otherFacts.1.value",
        "says “certified”, which needs a certification with its number, which no product can record yet",
      ],
      ["Item 2: included.1.note", "says “pure silk”, which needs a silk material"],
      ["care", "says “Naturally dyed”, which needs its dyes among the other facts"],
      ["assortedNote", "says “antique”, which is never allowed in a product’s words"],
    ])
  })

  // A shopper reads it after the craft's name.
  it("is found in the district too", () => {
    expect(needsOf({ district: "Certified handloom cluster, Birbhum" })).toEqual([
      [
        "district",
        "says “Certified”, which needs a certification with its number, which no product can record yet",
      ],
      [
        "district",
        "says “handloom”, which needs a making method that is handwoven, and its loom among the other facts",
      ],
    ])
  })

  // The Handloom Reservation Act, as the old store's own comment on its list of looms says.
  it("of a handloom is never backed by a power loom", () => {
    const makingMethod = { ...material("Woven"), claims: ["handwoven" as const] }
    for (const value of ["Power loom", "powerloom, in Malda", "A POWER-LOOM"])
      expect(
        needsOf({
          makingMethod,
          otherFacts: [{ name: "Loom", value }],
          description: "A handloom mat.",
        }),
        value
      ).toEqual([
        [
          "description",
          "says “handloom”, which needs a making method that is handwoven, and its loom among the other facts",
        ],
        ["otherFacts", "a power loom, and a handwoven product is woven on a handloom"],
      ])
    const both = [
      { name: "Loom", value: "Power loom for the ground" },
      { name: "Loom", value: "Pit loom for the border" },
    ]
    expect(needsOf({ makingMethod, otherFacts: both })).toEqual([])
  })

  it("in the name of a material or a making method is backed by what that one says of itself", () => {
    const makingMethod = { ...material("Hand painted and gilded"), claims: [] }
    expect(needsOf({ materials: [material("Silk")], makingMethod })).toEqual([
      ["materials", "says “Silk”, which needs a silk material"],
      ["makingMethod", "says “Hand painted”, which needs a making method that is hand painted"],
    ])
    const materials = [material("Silk", ["silk"])]
    const backed = { ...makingMethod, claims: ["hand_painted" as const] }
    expect(needsOf({ materials, makingMethod: backed })).toEqual([])
  })

  it("isn't made of what the parcel doesn't hold, nor of what the product is kept in or cleaned with", () => {
    const care = "Wipe it with a soft cotton cloth, and keep it in a jute bag."
    expect(needsOf({ notIncluded: ["silk cushion", "antique vase"], care })).toEqual([])
  })

  it("of natural dyes is backed by the fact that names them, whatever that one is called", () => {
    const otherFacts = [{ name: "Natural dyes", value: "Indigo and madder" }]
    expect(needsOf({ otherFacts, description: "With natural dyes." })).toEqual([])
  })

  it("isn't all that a handwoven product needs: its loom is asked for whatever its words say", () => {
    const makingMethod = { ...material("Handwoven"), claims: ["handwoven" as const] }
    expect(needsOf({ makingMethod })).toEqual([
      ["otherFacts", "no loom, which a handwoven product has to name, such as Loom: Pit loom"],
    ])
  })
})

describe("what would be better, and hides nothing", () => {
  // CAT-14
  it("is a weight under 20 g, which may have been typed in kilograms", () => {
    const light = "This is very light. Is the weight in grams?"
    const weighing = (grams: number) => notesOf({ parcel: { ...whole.parcel!, grams } })
    expect(weighing(0.4)).toEqual([["parcel.grams", light]])
    expect(weighing(19)).toEqual([["parcel.grams", light]])
    expect(weighing(20)).toEqual([])
    expect(weighing(0), "which is missing").toEqual([])
  })

  it("is no subtitle, no day of arrival, few photographs, and none up close or for scale", () => {
    const more = {
      subtitle: null,
      arrivedOn: null,
      photographs: [{ image: photo(1, "The saree"), shows: "full" as const }],
    }
    expect(verdictOf({ ...whole, ...more }).state).toBe("shown")
    expect(notesOf(more)).toEqual([
      ["subtitle", "none yet"],
      ["photographs", "fewer than three"],
      ["photographs", "none is up close or for scale"],
      ["arrivedOn", "missing, so the product is in no arrival batch"],
    ])
  })
})
