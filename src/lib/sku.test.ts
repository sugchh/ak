import { describe, expect, it } from "vitest"

import { nextSku, skuProblem, skuStart } from "./sku"

// From the old store's test of the same name.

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

it("what it starts with is known once the craft has its word and the item type its code", () => {
  expect(skuStart({ skuWord: "KANTHA" }, { skuCode: "SAR" })).toBe("KANTHA-SAR")
  // A craft saves itself as a draft from its first letters on, and a copy of either has neither.
  for (const none of [null, undefined, "", " "]) {
    expect(skuStart({ skuWord: none }, { skuCode: "SAR" })).toBeNull()
    expect(skuStart({ skuWord: "KANTHA" }, { skuCode: none })).toBeNull()
  }
  expect(skuStart(null, { skuCode: "SAR" })).toBeNull()
  expect(skuStart({ skuWord: "KANTHA" }, null)).toBeNull()
})

it("none is missing, whatever else is known", () => {
  for (const none of [null, undefined, "", "  "]) expect(skuProblem(none, null)).toBe("missing")
})

describe("the next SKU of a craft and an item type", () => {
  it("is one past the highest that is in use: after PATT-FAN-007 comes PATT-FAN-008", () => {
    expect(nextSku("PATT-FAN", ["PATT-FAN-007"])).toBe("PATT-FAN-008")
    expect(nextSku("PATT-FAN", ["PATT-FAN-001", "PATT-FAN-003"])).toBe("PATT-FAN-004")
  })

  it("starts at 001, whatever those of other products and the malformed ones hold", () => {
    const inUse = ["PATT-WAL-006", "KANTHA-FAN-009", "PATT-FAN-12", "PATT-FAN-0120", "patt-fan-004"]
    expect(nextSku("PATT-FAN", inUse)).toBe("PATT-FAN-001")
    expect(nextSku("PATT-FAN", [])).toBe("PATT-FAN-001")
  })

  it("is none past 999, which three digits can't say", () => {
    expect(nextSku("PATT-FAN", ["PATT-FAN-998"])).toBe("PATT-FAN-999")
    expect(nextSku("PATT-FAN", ["PATT-FAN-999"])).toBeNull()
  })
})
