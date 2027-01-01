import { describe, expect, it } from "vitest"

import { addressProblem } from "./product-address"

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
