import type { Refused } from "@/lib/panel-checks"
import { isObject } from "@/utilities/is-object"

// What is wrong in the open forms of the admin panel, each with the value that the store said it of. Payload keeps it as
// a mark on the field. An answer to an older question wipes such a mark, or puts one on a field that was mended
// meanwhile. So it is kept here as the store says it, and counts for as long as its field holds that value.

/** The fields of a form of Payload's, by their paths. */
export type Fields = Readonly<Record<string, unknown>>
/** What is wrong with a field, and the value that it holds then. */
export type Reason = Refused & Readonly<{ held: string }>

const word = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : ""
/** The address in Payload's API that a form saves to, by what the form says of itself. */
export function addressOfForm({ collectionSlug, globalSlug, id }: Record<string, unknown>) {
  const [list, number] = [word(collectionSlug), word(id)]
  if (!list) return `/api/globals/${word(globalSlug)}`
  return number ? `/api/${list}/${number}` : `/api/${list}`
}

const NONE: readonly Reason[] = []
const forms = new Map<string, Fields>()
const wrong = new Map<string, readonly Reason[]>()
const listeners = new Set<() => void>()

const fieldAt = (fields: unknown, path: string) => {
  const field = isObject(fields) ? fields[path] : undefined
  return isObject(field) ? field : {}
}
const heldAt = (fields: unknown, path: string) =>
  JSON.stringify(fieldAt(fields, path)["value"] ?? null)
/** What Payload's marks say of a form's fields. */
export const markedIn = (fields: unknown): readonly Reason[] =>
  Object.keys(isObject(fields) ? fields : {}).flatMap((path) => {
    const { valid, errorMessage } = fieldAt(fields, path)
    return valid === false && typeof errorMessage === "string"
      ? [{ path, message: errorMessage, held: heldAt(fields, path) }]
      : []
  })

function keep(address: string, reasons: readonly Reason[]) {
  if (reasons.length > 0) wrong.set(address, reasons)
  else if (!wrong.delete(address)) return
  for (const listener of listeners) listener()
}

/**
 * Whether a form says what it holds. The one that takes several photographs at once doesn't, and each of them is saved to
 * the same address.
 */
export const isNoted = (address: string) => forms.has(address)
export const fieldsAt = (address: string) => forms.get(address)
/** Says what an open form holds, or that it is closed. */
export function noteFields(address: string, fields: Fields | undefined) {
  if (fields) forms.set(address, fields)
  else {
    forms.delete(address)
    keep(address, NONE)
  }
}

/** The store refused a save of this form for these fields. With none of them, the form was saved as it stands. */
export function heardRefusal(address: string, refused: readonly Refused[]) {
  const fields = forms.get(address)
  if (!fields) return
  keep(
    address,
    refused.map(({ path, message }) => ({ path, message, held: heldAt(fields, path) }))
  )
}

/** The store has looked at each field of this form, as the form asked. It says nothing of one that was changed since. */
export function heardAnswer(address: string, asked: unknown, answer: unknown) {
  const now = forms.get(address)
  if (!now) return
  const isOfNow = (path: string) => heldAt(asked, path) === heldAt(now, path)
  const found = markedIn(answer)
    .filter(({ path }) => isOfNow(path))
    .map((refused) => ({ ...refused, held: heldAt(now, refused.path) }))
  keep(address, [...reasonsAt(address).filter(({ path }) => !isOfNow(path)), ...found])
}

export const reasonsAt = (address: string) => wrong.get(address) ?? NONE
export function onReasons(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Those of them that still hold, in the order of the form's fields. */
export function reasonsNow(reasons: readonly Reason[], fields: Fields): readonly Reason[] {
  if (reasons.length === 0) return NONE
  const order = Object.keys(fields)
  return reasons
    .filter(({ path, held }) => heldAt(fields, path) === held)
    .toSorted((one, other) => order.indexOf(one.path) - order.indexOf(other.path))
}
