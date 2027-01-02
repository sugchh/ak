import type { Currency } from "@payloadcms/plugin-ecommerce/types"

// Every amount of the store is a whole number of paise, where ₹1 is 100 (CAT-4), and here alone it becomes
// words, or comes from them. The digits are read and never multiplied, so no amount meets a float's rounding:
// 4.35 * 100 is 434.99999999999994.

/** The store's one currency, as the shop plugin takes it. */
export const RUPEES = {
  code: "INR",
  decimals: 2,
  label: "Indian rupee",
  symbol: "₹",
} as const satisfies Currency

/** The most that the store takes for an amount that somebody types, in paise: ₹10,00,000 (CAT-51). */
const MOST = 10_00_000_00

/** 1234567 becomes 12,34,567: the last three digits, then pairs. */
const grouped = (digits: string) => digits.replace(/\B(?=(?:\d{2})*\d{3}$)/g, ",")

/** What stands before an amount below zero: the minus sign, which is as wide as a digit, and no hyphen. */
const MINUS = "\u2212"

/** An amount as a shopper reads it: ₹1,499, ₹1,25,000, and ₹4,912.63 only when there are paise. */
export function formatINR(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new TypeError(`No whole number of paise: ${paise}`)
  const digits = String(Math.abs(paise)).padStart(3, "0")
  const part = digits.slice(-2)
  const rupees = `₹${grouped(digits.slice(0, -2))}${part === "00" ? "" : `.${part}`}`
  return paise < 0 ? `${MINUS}${rupees}` : rupees
}

/** What a shopper pays for a delivery: a charge of nothing reads Free (CAT-4). */
export const deliveryAmount = (paise: number): string => (paise === 0 ? "Free" : formatINR(paise))

/**
 * What was typed as an amount in rupees, in paise. It is null while no digit is there yet, and undefined for
 * words that are no amount. What comes after the second decimal stays as a part of a paisa, so that
 * `amountProblem` refuses it.
 */
export function paiseTyped(typed: string): number | null | undefined {
  const [match, sign, rupees = "", decimals = ""] =
    /^([-−]?)(\d*)(?:\.(\d*))?$/.exec(typed.replace(/[₹,\s]/g, "")) ?? []
  if (match === undefined) return undefined
  if (!rupees && !decimals) return null
  const paise = Number(`${rupees}${decimals.slice(0, 2).padEnd(2, "0")}.${decimals.slice(2)}`)
  return sign && paise > 0 ? -paise : paise
}

/** An amount in paise as it may be typed again, without the sign of the rupee. One that is refused stays whole. */
export function rupeesTyped(paise: number): string {
  // A keyboard has a hyphen for the minus sign.
  if (Number.isSafeInteger(paise)) return formatINR(paise).replace("₹", "").replace(MINUS, "-")
  const [digits = "", rest = ""] = String(Math.abs(paise)).split(".")
  const all = digits.padStart(3, "0")
  return `${paise < 0 ? "-" : ""}${grouped(all.slice(0, -2))}.${all.slice(-2)}${rest}`
}

/** An amount in rupees as a search engine takes one: 1499, and 1499.50 only when there are paise. */
export const priceForMachines = (paise: number): string => formatINR(paise).replace(/[₹,]/g, "")

/** Why an amount is refused, in the words that stand beside its field, or null when it is right (CAT-51). */
export function amountProblem(paise: unknown): string | null {
  if (typeof paise !== "number" || !Number.isFinite(paise))
    return "Type an amount in rupees, such as 1,499."
  if (paise < 0) return "An amount can’t be less than ₹0."
  if (!Number.isInteger(paise)) return "An amount has two decimals at most, such as 1,499.50."
  if (paise > MOST) return `An amount can’t be more than ${formatINR(MOST)}.`
  return null
}

/** The check of a field for an amount: why it is refused, or true. One that isn't there is no error. */
export const isAmount = (paise: unknown): string | true =>
  paise == null || (amountProblem(paise) ?? true)
