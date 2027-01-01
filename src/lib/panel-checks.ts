import { isObject } from "@/utilities/deepMerge"

// What a part of the admin panel is told from outside, by the store or by the browser, each with the check that it is
// what it should be.

const isDay = (value: unknown) => typeof value === "string" && !Number.isNaN(Date.parse(value))

/** Who changed something last, and when. */
export type LastChange = Readonly<{ by: string; at: string }>
/** The last change of each field of a form, by its path. */
export type Changes = Readonly<Record<string, LastChange>>
const isChange = (value: unknown) =>
  isObject(value) && typeof value["by"] === "string" && isDay(value["at"])
export const isChanges = (answer: unknown): answer is Changes =>
  isObject(answer) && Object.values(answer).every(isChange)

/** What the store says once a count is saved from the list of products. */
type Counted = Readonly<{ count: number; updatedAt: string }>
export const isCounted = (answer: unknown): answer is Counted =>
  isObject(answer) && typeof answer["count"] === "number" && isDay(answer["updatedAt"])

/** Where the browser stands in the tab's history. */
export type Step = Readonly<{ index: number; url: string | null }>
// The browser's own is of a kind of its own, which has its fields by inheritance.
export const isStep = (entry: unknown): entry is Step =>
  isObject(entry) &&
  typeof entry["index"] === "number" &&
  (entry["url"] === null || typeof entry["url"] === "string")

/** A product, or an option with its product, as Payload answers a save of it. */
export type Saved = Readonly<{ id: number; product?: number | { id: number }; _status?: unknown }>
const isNumbered = (value: unknown) => isObject(value) && typeof value["id"] === "number"
const isSavedOne = (doc: unknown): doc is Saved =>
  isObject(doc) &&
  isNumbered(doc) &&
  (doc["product"] === undefined || typeof doc["product"] === "number" || isNumbered(doc["product"]))
export const isSaved = (answer: unknown): answer is Readonly<{ doc: Saved; message: string }> =>
  isObject(answer) && typeof answer["message"] === "string" && isSavedOne(answer["doc"])

/** The first thing that a refusal of Payload's says, or undefined. */
export function refusalIn(answer: unknown): string | undefined {
  const errors: unknown = isObject(answer) ? answer["errors"] : undefined
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined
  const words = isObject(first) ? first["message"] : undefined
  return typeof words === "string" ? words : undefined
}
