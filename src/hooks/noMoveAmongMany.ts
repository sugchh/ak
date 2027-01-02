import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeOperationHook,
  type TypeWithID,
} from "payload"

import { addressIn, type Moving } from "@/lib/folders"

type Moved = TypeWithID & {
  _status?: "draft" | "published" | null
  slug?: string | null
  title: string
}

/** Marks a change to many documents that somebody asks for, in the admin panel's list or by the API. */
const MANY = "isToMany"
const markMany: CollectionBeforeOperationHook = ({ args, req }) => {
  const isToMany = "data" in args && "where" in args && !("id" in args)
  if (isToMany && !args.overrideAccess) req.context[MANY] = true
}

const refuseMove =
  (relationTo: Moving): CollectionBeforeChangeHook<Moved> =>
  async ({ data, originalDoc, req }) => {
    if (!req.context[MANY] || data._status !== "published" || !data.slug || !originalDoc) return
    // The newest version may be a draft whose address is another already.
    const shown = await req.payload.findByID({
      collection: relationTo,
      id: originalDoc.id,
      depth: 0,
      req,
      select: { _status: true, slug: true },
    })
    if (shown._status !== "published" || shown.slug === data.slug) return
    const [from, to] = [shown.slug, data.slug].map((name) => addressIn(relationTo, name))
    throw new APIError(
      `“${data.title}” would move from ${from} to ${to}. Publish it from its own form, which asks first.`,
      409,
      null,
      true
    )
  }

/**
 * Keeps a change to many documents from moving one of them to another address. The list asks one question for all that
 * is ticked, and a move wants one of its own (CAT-23). The others are changed all the same.
 */
export const noMoveAmongMany = (relationTo: Moving) => ({
  beforeOperation: markMany,
  beforeChange: refuseMove(relationTo),
})
