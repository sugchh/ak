import { describe, expect, it } from "vitest"

import { addressesFor, addressProblem } from "./product-address"

// The old store's rule for a product's name in its address, and its cases from publishable.test.ts.
describe("a product's name in its address", () => {
  it("is small letters a to z, digits and single hyphens, 100 characters at most", () => {
    for (const right of ["indigo-kantha-saree", "saree-2", "a", "a".repeat(100)])
      expect(addressProblem(right), right).toBeNull()
    for (const wrong of ["Indigo-Saree", "indigo--saree", "-saree", "saree-", "a saree", "a_saree"])
      expect(addressProblem(wrong), wrong).toContain(
        "holds more than small letters a to z, digits and single hyphens"
      )
    expect(addressProblem("a".repeat(101))).toBe("longer than 100 characters")
  })

  it("names the address to type where taking its accents off is enough, and never one that drops a letter", () => {
    expect(addressProblem("papier-mâché-chhau-mask")).toContain("Type papier-mache-chhau-mask.")
    for (const wrong of ["straße-saree", "কাঁথা-শাড়ি", "नक्शी", "papier-mâché-mask!"])
      expect(addressProblem(wrong), wrong).not.toContain("Type")
  })

  it("is missing when it is empty", () => {
    for (const none of [null, undefined, "", " "]) expect(addressProblem(none)).toBe("missing")
  })
})

// CAT-24
describe("the addresses that a product could have, the best first", () => {
  const first = (count: number, about: Parameters<typeof addressesFor>[0]) =>
    addressesFor(about).take(count).toArray()
  const kantha = { craft: "Kantha", itemType: "Saree", sku: "KANTHA-SAR-014" }

  it("start with its title alone, without its accents and its marks", () => {
    for (const [title, address] of [
      ["Indigo Kantha Saree", "indigo-kantha-saree"],
      ["  Hand fan (set of 2) ", "hand-fan-set-of-2"],
      ["Papier-mâché mask", "papier-mache-mask"],
      ["The weaver’s “blue” bag", "the-weavers-blue-bag"],
    ] as const)
      expect(first(1, { ...kantha, title }), title).toEqual([address])
    for (const none of ["", " – "]) expect(first(1, { ...kantha, title: none }), none).toEqual([])
  })

  it("take the craft, the item type and the SKU's number, one after the other, and none that the title says", () => {
    expect(first(5, { ...kantha, title: "Red birds" })).toEqual([
      "red-birds",
      "red-birds-kantha",
      "red-birds-kantha-saree",
      "red-birds-kantha-saree-014",
      "red-birds-kantha-saree-014-2",
    ])
    expect(first(3, { ...kantha, title: "Indigo saree" })).toEqual([
      "indigo-saree",
      "indigo-saree-kantha",
      "indigo-saree-kantha-014",
    ])
  })

  it("count on where nothing else tells two products apart", () => {
    const about = { title: "Red birds", craft: null, itemType: null, sku: null }
    expect(first(3, about)).toEqual(["red-birds", "red-birds-2", "red-birds-3"])
  })

  it("start with the craft and the item type for a title in another script, which the address can't spell", () => {
    expect(first(2, { ...kantha, title: "কাঁথা শাড়ি" })).toEqual([
      "kantha-saree",
      "kantha-saree-014",
    ])
    // What is left of it says too little by itself.
    expect(first(1, { ...kantha, title: "নকশি stole" })).toEqual(["stole-kantha-saree"])
    // A number in the craft's own name is no SKU's.
    const plain = { title: "কাঁথা", craft: "Type 9", itemType: null, sku: null }
    expect(first(2, plain)).toEqual(["type-9", "type-9-2"])
    // Until more is known of it, so that no save is refused for want of an address.
    const alone = { title: "কাঁথা", craft: null, itemType: null, sku: null }
    expect(first(3, alone)).toEqual(["piece", "piece-2", "piece-3"])
  })

  it("are 100 characters at most, cut between two words", () => {
    const title = "A very long name of a saree ".repeat(5)
    for (const address of first(6, { ...kantha, title })) {
      expect(addressProblem(address), address).toBeNull()
      expect(address).not.toMatch(/-(?:v|ve|ver|lon|nam|sar|sare)(?:-kantha|$)/)
    }
  })
})
