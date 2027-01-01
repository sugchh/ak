import type { CollectionAfterChangeHook, TypeWithID } from "payload"

import { addressIn, type Moving } from "@/lib/data/old-addresses"

type Published = TypeWithID & { slug?: string | null; _status?: "draft" | "published" | null }

/**
 * Writes down the address that a document is published at, so that it leads to the document wherever that one moves
 * (CAT-23). A document that takes the old address of another has it from then on. A draft's address is nobody's yet.
 */
export const keepAddress =
  (relationTo: Moving): CollectionAfterChangeHook<Published> =>
  async ({ doc, req }) => {
    if (doc._status !== "published" || !doc.slug) return
    const address = addressIn(relationTo, doc.slug)
    const list = { collection: "oldAddresses", req } as const
    const { docs } = await req.payload.find({
      ...list,
      depth: 0,
      limit: 1,
      pagination: false,
      where: { address: { equals: address } },
    })
    const [kept] = docs
    if (kept && kept.leadsTo?.relationTo === relationTo && kept.leadsTo.value === doc.id) return
    const data = { address, leadsTo: { relationTo, value: Number(doc.id) } }
    await (kept
      ? req.payload.update({ ...list, id: kept.id, data })
      : req.payload.create({ ...list, data }))
  }
