import type { CollectionAfterChangeHook, TypeWithID } from "payload"

import { keptAt } from "@/lib/data/old-addresses"
import { addressIn, type Moving } from "@/lib/folders"

type Published = TypeWithID & { slug?: string | null; _status?: "draft" | "published" | null }

/**
 * Writes down the address that a document is published at, so that it leads to the document wherever that one moves
 * (CAT-23). Nobody else is given it after that (lib/data/taken.ts), until the document is deleted for good. A draft's
 * address is nobody's yet.
 */
export const keepAddress =
  (relationTo: Moving): CollectionAfterChangeHook<Published> =>
  async ({ doc, req }) => {
    if (doc._status !== "published" || !doc.slug) return
    const address = addressIn(relationTo, doc.slug)
    const kept = await keptAt({ payload: req.payload, req }, address)
    if (kept?.leadsTo?.relationTo === relationTo && kept.leadsTo.value === doc.id) return
    const list = { collection: "oldAddresses", req } as const
    const data = { address, leadsTo: { relationTo, value: Number(doc.id) } }
    await (kept
      ? req.payload.update({ ...list, id: kept.id, data })
      : req.payload.create({ ...list, data }))
  }
