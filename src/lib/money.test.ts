import { describe, expect, it } from "vitest"

import { amountProblem, deliveryAmount, formatINR, paiseTyped, rupeesTyped } from "./money"

// CAT-4. The amounts are the spec's own, in paise as the store keeps them.
describe("formatINR", () => {
  it("writes rupees with Indian grouping", () => {
    expect(formatINR(149900)).toBe("₹1,499")
    expect(formatINR(1_25_000_00)).toBe("₹1,25,000")
    expect(formatINR(10_00_000_00)).toBe("₹10,00,000")
    expect(formatINR(75000)).toBe("₹750")
    expect(formatINR(0)).toBe("₹0")
  })

  it("writes paise only when there are some, and then both digits", () => {
    expect(formatINR(491263)).toBe("₹4,912.63")
    expect(formatINR(134950)).toBe("₹1,349.50")
    expect(formatINR(5)).toBe("₹0.05")
  })

  it("keeps the sign of an amount below zero, as a credit note's line has it", () => {
    // DESIGN.md, the Rupee Rule: the minus sign, and no hyphen.
    expect(formatINR(-25050)).toBe("−₹250.50")
    expect(paiseTyped(formatINR(-25050))).toBe(-25050)
  })

  it("refuses what is no whole number of paise, such as an amount in rupees passed by mistake", () => {
    expect(() => formatINR(1499.5)).toThrow("1499.5")
  })
})

it("a delivery that costs nothing reads Free, and any other its amount (CAT-4)", () => {
  expect(deliveryAmount(0)).toBe("Free")
  expect(deliveryAmount(9900)).toBe("₹99")
})

describe("an amount typed in rupees", () => {
  it.each([
    ["1499", 149900],
    ["1,499", 149900],
    ["₹1,499", 149900],
    ["₹ 1,25,000.50", 12500050],
    ["4912.63", 491263],
    ["1349.5", 134950],
    // 1.005 * 100 is 100.49999999999999 in a float, and 4.35 * 100 is 434.99999999999994.
    ["4.35", 435],
    ["1499.", 149900],
    [".5", 50],
    ["0", 0],
    ["-5", -500],
  ])("%s is %d paise", (typed, paise) => {
    expect(paiseTyped(typed)).toBe(paise)
  })

  it("keeps what comes after the second decimal, so that it can be refused and is never rounded", () => {
    expect(paiseTyped("1499.999")).toBe(149999.9)
    expect(paiseTyped("1.005")).toBe(100.5)
  })

  it("is none while no digit is typed yet, and can't be one with anything else in it", () => {
    for (const typed of ["", " ", "-", "₹", "."]) expect(paiseTyped(typed), typed).toBeNull()
    for (const typed of ["12 rupees", "1.2.3", "1e5", "5-"])
      expect(paiseTyped(typed), typed).toBeUndefined()
  })

  it("shows an amount again as it may be typed", () => {
    expect(rupeesTyped(149900)).toBe("1,499")
    expect(rupeesTyped(491263)).toBe("4,912.63")
    expect(rupeesTyped(-500)).toBe("-5")
    // One that is refused stays as it was typed.
    expect(rupeesTyped(149999.9)).toBe("1,499.999")
    expect(rupeesTyped(-0.5)).toBe("-0.005")
  })
})

// CAT-51
describe("amountProblem", () => {
  it("has nothing against an amount from ₹0 to ₹10,00,000 with two decimals at most", () => {
    for (const paise of [0, 1, 149900, 491263, 10_00_000_00])
      expect(amountProblem(paise), String(paise)).toBeNull()
  })

  it("names what is wrong with any other", () => {
    expect(amountProblem(-1)).toBe("An amount can’t be less than ₹0.")
    expect(amountProblem(149999.9)).toBe("An amount has two decimals at most, such as 1,499.50.")
    expect(amountProblem(10_00_000_01)).toBe("An amount can’t be more than ₹10,00,000.")
    for (const none of [Number.NaN, Number.POSITIVE_INFINITY, "1499", {}])
      expect(amountProblem(none)).toBe("Type an amount in rupees, such as 1,499.")
  })
})
