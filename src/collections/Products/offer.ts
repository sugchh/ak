import type { Endpoint, PayloadRequest } from "payload"

import { forOwner } from "@/endpoints/own"
import { suggestionFor } from "@/lib/data/suggestions"
import { numberOf } from "@/utilities/number-of"

const textIn = (asked: unknown) => (typeof asked === "string" ? asked : "")

/** The craft and the item type of an option are its product's. */
async function chosenOf(req: PayloadRequest, product: number) {
  const newest = await req.payload.findByID({
    collection: "products",
    id: product,
    depth: 0,
    disableErrors: true,
    draft: true,
    req,
    select: { craft: true, itemType: true },
    trash: true,
  })
  return { craft: numberOf(newest?.craft), itemType: numberOf(newest?.itemType) }
}

/**
 * Answers a product's form, or an option's, with what the store suggests in it before anything is saved: the next free
 * SKU (CAT-19) and a free address (CAT-24).
 */
export const offer: Endpoint = {
  method: "get",
  path: "/offer",
  handler: forOwner(async (req) => {
    const { id, title, craft, itemType, sku, product } = req.query
    const ofOption = numberOf(product)
    const chosen =
      ofOption === undefined
        ? { craft: numberOf(craft), itemType: numberOf(itemType) }
        : await chosenOf(req, ofOption)
    const known = { id: numberOf(id), title: textIn(title), sku: textIn(sku) || null, ...chosen }
    const suggested = await suggestionFor(req, known)
    return Response.json(suggested, { headers: { "Cache-Control": "no-store" } })
  }),
}
