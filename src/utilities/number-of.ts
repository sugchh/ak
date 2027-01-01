import { isObject } from "./deepMerge"

/** The number of a document that is given whole, by its number, or by its number as an address writes it. */
export function numberOf(thing: unknown): number | undefined {
  const id = isObject(thing) ? thing["id"] : thing
  const number = typeof id === "string" && id.trim() ? Number(id) : id
  // Postgres counts its documents with such a number.
  return typeof number === "number" && Number.isInteger(number) && number > 0 && number < 2 ** 31
    ? number
    : undefined
}
