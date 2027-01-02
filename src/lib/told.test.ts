import { describe, expect, it } from "vitest"

import { afterSave, inList, told, toldOfOption, type Known, type Named } from "./told"
import { verdictOf, type Reason } from "./verdict"
import { option, whole, withOptions } from "./verdict.fixtures"

// What the admin panel says of a verdict (CAT-10). Each field's own label comes from Payload's config, and
// tests/int/told.int.spec.ts reads those: here a field is named by its path.
const name = ({ of, row, at, says }: Reason): Named => ({
  of: of ?? null,
  ...(row && { row }),
  label: at.path,
  where: "Its tab",
  at,
  says,
})
const shown = verdictOf(whole)
const sold = verdictOf({ ...whole, inventory: 0 })
const hidden = verdictOf({ ...whole, priceInINR: 0, hsCode: null })
type Judged = typeof shown
/** A product by what was published of it and by its newest draft, either of which may be missing. */
const known = ({ live, newest }: { live: Judged | null; newest: Judged | null }): Known => {
  if (live && newest) return { kind: "redrafted", published: live, draft: newest }
  return live ? { kind: "published", published: live } : { kind: "unpublished", newest: newest! }
}
const draft = (more: object = {}) => verdictOf({ ...whole, ...more, _status: "draft" })

describe("after a save", () => {
  it("says that the product is on sale, or that it has sold out", () => {
    expect(afterSave(known({ live: shown, newest: null }), name)).toBe(
      "Saved. This product is on sale"
    )
    expect(afterSave(known({ live: sold, newest: null }), name)).toBe(
      "Saved. Shoppers can see this product, and it has sold out"
    )
  })

  it("says that shoppers can't see it, and each reason by the thing that it is about", () => {
    expect(afterSave(known({ live: hidden, newest: null }), name)).toBe(
      "Saved, but shoppers can’t see this product: “priceInINR”: 0, which counts as missing; “hsCode”: missing"
    )
    const small = verdictOf(withOptions(option(1, "Small", { sku: null })))
    expect(afterSave(known({ live: small, newest: null }), name)).toBe(
      "Saved, but shoppers can’t see this product: Option Small, “sku”: missing"
    )
  })

  it("names three reasons, and counts the others, which the form lists", () => {
    const bare = verdictOf({
      ...whole,
      priceInINR: 0,
      hsCode: null,
      state: null,
      sku: null,
      craft: null,
    })
    expect(afterSave(known({ live: bare, newest: null }), name)).toMatch(
      /: “state”: missing; “priceInINR”: .*; “sku”: missing; and 2 more$/
    )
  })

  it("says what a draft is, and what shoppers see meanwhile", () => {
    expect(afterSave(known({ live: null, newest: draft() }), name)).toBe(
      "Saved, but shoppers can’t see this product: it’s a draft"
    )
    expect(afterSave(known({ live: shown, newest: draft() }), name)).toBe(
      "Saved as a draft. Shoppers see the product as it was published, until you publish this"
    )
    expect(afterSave(known({ live: hidden, newest: draft() }), name)).toBe(
      "Saved as a draft. Shoppers can’t see this product until you publish it"
    )
    // Published, it would be as hidden as before (CAT-10).
    expect(afterSave(known({ live: hidden, newest: draft({ hsCode: null }) }), name)).toBe(
      "Saved as a draft. Shoppers can’t see this product. Before it can go on sale, it needs: “hsCode”: missing"
    )
    expect(afterSave(known({ live: shown, newest: draft({ hsCode: null }) }), name)).toBe(
      "Saved as a draft. Shoppers see the product as it was published, until you publish this. It still needs: “hsCode”: missing"
    )
    const thrown = verdictOf({ ...whole, deletedAt: whole.updatedAt })
    expect(afterSave(known({ live: null, newest: thrown }), name)).toBe(
      "Saved, but shoppers can’t see this product: it’s in the trash"
    )
  })
})

it("a list says in a word or two whether shoppers see a product", () => {
  expect([shown, sold, hidden, undefined].map(inList)).toEqual([
    "On sale",
    "Sold out",
    "Hidden, for 2 reasons",
    "Not published",
  ])
  expect(inList(verdictOf({ ...whole, hsCode: null }))).toBe("Hidden, for one reason")
})

describe("the form's panel", () => {
  const panel = (live: typeof shown | null, newest: typeof shown | null) => {
    const { heading, more, needs, isShown } = told(known({ live, newest }), name)
    return { heading, more, needs: needs.map(({ label }) => label), isShown }
  }

  it("says what shoppers see now, with what the product still needs", () => {
    expect(panel(shown, null)).toEqual({
      isShown: true,
      heading: "This product is on sale",
      more: null,
      needs: [],
    })
    expect(panel(sold, null)).toMatchObject({
      isShown: true,
      heading: "Shoppers can see this product. It has sold out",
    })
    expect(panel(hidden, null)).toEqual({
      isShown: false,
      heading: "Shoppers can’t see this product",
      more: "It is published, and it still needs:",
      needs: ["priceInINR", "hsCode"],
    })
  })

  it("says of a draft what it needs before it can go on sale, or that it has it all", () => {
    expect(panel(null, draft({ hsCode: null }))).toEqual({
      isShown: false,
      heading: "Shoppers can’t see this product",
      more: "It’s a draft. Before it can go on sale, it needs:",
      needs: ["hsCode"],
    })
    expect(panel(null, draft())).toMatchObject({
      more: "It’s a draft, and it has all that it needs. Publish it, and it is on sale.",
    })
  })

  // The form holds the newest draft, so what is asked for is what that one lacks, and the heading is what shoppers see.
  it("tells a published product from the newer draft in its form", () => {
    expect(panel(shown, draft())).toMatchObject({
      isShown: true,
      heading: "This product is on sale",
      more: "This form holds a newer draft. Shoppers see it once you publish it.",
      needs: [],
    })
    expect(panel(shown, draft({ priceInINR: 0 }))).toMatchObject({
      isShown: true,
      heading: "This product is on sale",
      more: "This form holds a newer draft. Published as it is, it would be refused or take the product off sale, since it needs:",
      needs: ["priceInINR"],
    })
    expect(panel(hidden, draft())).toMatchObject({
      isShown: false,
      heading: "Shoppers can’t see this product",
      more: "This form holds a newer draft, and it has all that it needs. Publish it, and it is on sale.",
      needs: [],
    })
    expect(panel(hidden, draft({ hsCode: null }))).toMatchObject({
      isShown: false,
      more: "This form holds a newer draft. Before it can go on sale, it needs:",
      needs: ["hsCode"],
    })
  })

  it("says that a product is in the trash, and asks nothing of it", () => {
    const thrown = verdictOf({ ...whole, deletedAt: whole.updatedAt, hsCode: null })
    expect(panel(null, thrown)).toEqual({
      isShown: false,
      heading: "Shoppers can’t see this product",
      more: "It’s in the trash.",
      needs: [],
    })
  })

  it("gives what is worth a look beside what is needed", () => {
    const light = verdictOf({ ...whole, parcel: { ...whole.parcel!, grams: 5 } })
    expect(told(known({ live: light, newest: null }), name).notes).toMatchObject([
      { label: "parcel.grams", says: "This is very light. Is the weight in grams?" },
    ])
  })
})

// CAT-12 and CAT-71: its own form needs neither its name nor the way to itself.
it("the form of an option lists its own reasons, each by its row, and counts the product's others", () => {
  const sizes = [{ measure: "length" as const }, { measure: "width" as const, centimetres: 20 }]
  const own = { sizes: [...sizes, { measure: "height" as const }], sku: null }
  const products = { ...withOptions(option(1, "Small", own), option(2, "Large")), hsCode: null }
  const all = told(known({ live: verdictOf(products), newest: null }), name)
  const line = ({ of, row, where, label, says }: Named) => [of, row, where, `${label}: ${says}`]
  expect(all.notes.filter(({ at }) => at.id === 1).map(line)).toEqual([
    ["Option Small", "Measurement 1", "Its tab", "sizes.0.centimetres: missing"],
    ["Option Small", "Measurement 3", "Its tab", "sizes.2.centimetres: missing"],
  ])
  const { needs, notes, others } = toldOfOption(all, 1)
  expect(needs.map(line)).toEqual([[null, undefined, "", "sku: missing"]])
  expect(notes.map(line)).toEqual([
    ["Measurement 1", undefined, "", "sizes.0.centimetres: missing"],
    ["Measurement 3", undefined, "", "sizes.2.centimetres: missing"],
  ])
  expect(others, "its HS code").toBe(1)
  expect(afterSave(known({ live: verdictOf(products), newest: null }), name)).toContain(
    "Option Small, “sku”: missing"
  )
  const claim = { included: [{ quantity: 1, item: "silk saree" }] }
  const claiming = verdictOf(withOptions(option(1, "Small", claim)))
  expect(afterSave(known({ live: claiming, newest: null }), name)).toBe(
    "Saved, but shoppers can’t see this product: Option Small, Item 1, “included.0.item”: says “silk”, which needs a silk material"
  )
})
