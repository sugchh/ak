import { expect, it } from "vitest"

import { skuProblem } from "./sku"

// From the old store's test of the same name. Its suggestions come with the product form (ticket #9).

it("a SKU is its craft's word of 3 to 10 capitals, its item type's three, and three digits", () => {
  for (const right of ["KANTHA-SAR-001", "PATT-FAN-999", "ABCDEFGHIJ-FAN-001"])
    expect(skuProblem(right, null), right).toBeNull()
  for (const wrong of [
    "ABCDEFGHIJK-FAN-001",
    "AB-FAN-001",
    "PATT-FANS-001",
    "PATT-FAN-01",
    "PATT-FAN-0120",
    "patt-fan-004",
    "PATT FAN 004",
  ])
    expect(skuProblem(wrong, null), wrong).toBe("malformed")
})

it("it starts with the product's own craft and item type, once both are known", () => {
  expect(skuProblem("KANTHA-SAR-001", "KANTHA-SAR")).toBeNull()
  expect(skuProblem("KANTHA-SAR-001", "KANTHA-DIA")).toBe("misplaced")
  expect(skuProblem("KANTHA-SAR-001", "KANTH-SAR")).toBe("misplaced")
})

it("none is missing, whatever else is known", () => {
  for (const none of [null, undefined, "", "  "]) expect(skuProblem(none, null)).toBe("missing")
})
