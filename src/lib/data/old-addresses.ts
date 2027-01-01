import type { PayloadRequest } from "payload"

import { addressIn, isMoving } from "@/lib/folders"
import { isRead } from "@/lib/product"

import type { Asking } from "./answered"
import { shownProducts } from "./verdicts"

/** What was once published at this address, as hooks/keepAddress.ts wrote it down, or undefined. */
export async function keptAt({ payload, req }: Asking, address: string) {
  const { docs } = await payload.find({
    collection: "oldAddresses",
    depth: 0,
    limit: 1,
    pagination: false,
    where: { address: { equals: address } },
    ...(req && { req }),
  })
  return docs[0]
}

/**
 * Where a shopper finds today what was once published at this address, or null. Nothing is said of a document that no
 * shopper may see. Whoever asks has looked for a document at the address itself first.
 */
export async function addressNow(asking: Asking, address: string): Promise<string | null> {
  const { payload, req } = asking
  const leadsTo = (await keptAt(asking, address))?.leadsTo
  if (!leadsTo) return null
  const { docs } = await payload.find({
    collection: leadsTo.relationTo,
    depth: 0,
    limit: 1,
    overrideAccess: false,
    pagination: false,
    select: { slug: true },
    where: {
      and: [
        { id: { equals: leadsTo.value } },
        { _status: { equals: "published" } },
        // Whoever runs the store reads a hidden one too, and the address is for shoppers.
        { id: { in: await shownProducts(req ?? { payload }) } },
      ],
    },
    ...(req && { req }),
  })
  const now = docs[0] && addressIn(leadsTo.relationTo, docs[0].slug)
  return now && now !== address ? now : null
}

/**
 * The document of a list that was once published by this name, and that the links to it lead to for good (CAT-23); or
 * null, also once that document is deleted for good. In the trash it can still come back.
 */
export async function ledTo(req: PayloadRequest, list: string, name: string) {
  if (!isMoving(list)) return null
  const to = (await keptAt({ payload: req.payload, req }, addressIn(list, name)))?.leadsTo
  if (!to) return null
  return req.payload.findByID({
    collection: to.relationTo,
    id: isRead(to.value) ? to.value.id : to.value,
    depth: 0,
    disableErrors: true,
    draft: true,
    req,
    select: { title: true },
    trash: true,
  })
}
