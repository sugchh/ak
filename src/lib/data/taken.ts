import type { PayloadRequest } from "payload"

import { givenAway, isGivenAway } from "./given"
import { ledTo } from "./old-addresses"
import { waitForNames } from "./one-at-a-time"
import { whoHas } from "./who-has"

/** The lists of which two documents may not share a name in the address, a word or a code. Each has a title. */
const LISTS = ["crafts", "itemTypes", "pages", "products"] as const
type List = (typeof LISTS)[number]
const isList = (slug: string | undefined): slug is List => LISTS.some((list) => list === slug)

type Asked = Readonly<{
  list: string | undefined
  /** The document that is saved, or undefined while it has no number. */
  id: number | undefined
  field: string
  value: string
  /** What the form calls it: "address". */
  what: string
}>

/**
 * Why a document can't have this value in this field, as its form says it, or null (CAT-52). Another's counts as it was
 * published, as a newer draft has it, and in the trash, since what lies there can come back. Whoever is published with
 * it keeps it, whatever a draft asks for. An address that led to another document leads there for good (CAT-23).
 */
export async function whyTaken(req: PayloadRequest, { list, id, field, value, what }: Asked) {
  if (!isList(list)) throw new Error(`${list} has no rule yet for what only one of it can have`)
  await waitForNames(req)
  const all = await whoHas(req, list, field, { equals: value })
  if (all.some((each) => each.id === id && each.isPublished)) return null
  const other = all.find((each) => each.id !== id)
  // A draft may have no title yet, and has the value all the same.
  if (other) return `“${other.doc.title || "Untitled"}” has this ${what} already. Type another.`
  const first = field === "slug" ? await ledTo(req, list, value) : null
  if (first && first.id !== id)
    return `“${first.title}” had this ${what} before, and its links still lead there. Type another.`
  return isGivenAway(req, `${list} ${field} ${value}`, id) ? givenAway(what) : null
}
