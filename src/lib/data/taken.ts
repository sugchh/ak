import type { PayloadRequest } from "payload"

import { waitForNames } from "./one-at-a-time"

/** The lists of which two documents may not share a name in the address, a word or a code. Each has a title. */
const LISTS = ["categories", "crafts", "itemTypes", "pages", "products"] as const
type List = (typeof LISTS)[number]
const isList = (slug: string | undefined): slug is List => LISTS.some((list) => list === slug)

type Asked = Readonly<{
  list: string | undefined
  /** The document that is saved, or undefined while it has no number. */
  id: number | string | undefined
  field: string
  value: string
}>

/**
 * The title of another document of the list that has this value in this field, or null (CAT-52). It counts as it was
 * published, as a newer draft has it, and in the trash, since what lies there can come back.
 */
export async function takenBy(req: PayloadRequest, { list, id, field, value }: Asked) {
  if (!isList(list)) throw new Error(`${list} has no rule yet for what only one of it can have`)
  await waitForNames(req)
  const others = id === undefined ? [] : [{ id: { not_equals: id } }]
  for (const draft of [false, true]) {
    const { docs } = await req.payload.find({
      collection: list,
      depth: 0,
      draft,
      limit: 1,
      pagination: false,
      req,
      select: { title: true },
      trash: true,
      where: { and: [{ [field]: { equals: value } }, ...others] },
    })
    const [other] = docs
    // A draft may have no title yet, and has the value all the same.
    if (other) return other.title || "Untitled"
  }
  return null
}
