import { Forbidden, type Endpoint, type PayloadRequest } from "payload"

import { checkRole } from "@/access/utilities"
import { offerFor } from "@/lib/data/offers"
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
 * Answers a product's form, or an option's, with what the store offers in it before anything is saved: the next free
 * SKU (CAT-19) and a free address (CAT-24).
 */
export const offer: Endpoint = {
  method: "get",
  path: "/offer",
  handler: async (req) => {
    if (!checkRole(["admin"], req.user)) throw new Forbidden(req.t)
    const { id, title, craft, itemType, sku, product } = req.query
    const ofOption = numberOf(product)
    const chosen =
      ofOption === undefined
        ? { craft: numberOf(craft), itemType: numberOf(itemType) }
        : await chosenOf(req, ofOption)
    const known = { id: numberOf(id), title: textIn(title), sku: textIn(sku) || null, ...chosen }
    return Response.json(await offerFor(req, known), { headers: { "Cache-Control": "no-store" } })
  },
}
