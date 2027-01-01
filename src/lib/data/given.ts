import type { PayloadRequest } from "payload"

// Payload checks every document that one change is for, and then writes them. So nothing that a check can read says what
// the same change is about to give to another of them, and two would get one address.

const GIVEN = "givenInThisChange"

/** Starts a change to many documents, which has given nothing yet. */
export function startMany({ context }: PayloadRequest) {
  context[GIVEN] = new Map<string, number | undefined>()
}

/** Gives something that only one may have to a document, or says that this change has given it to another already. */
export function isGivenAway({ context }: PayloadRequest, what: string, to: number | undefined) {
  const given = context[GIVEN]
  if (!(given instanceof Map)) return false
  if (!given.has(what)) given.set(what, to)
  return given.get(what) !== to
}

/** What the form says then. No form sends such a change, so it names no other document. */
export const givenAway = (what: string) =>
  `The same change gives this ${what} to another. Only one can have it.`
