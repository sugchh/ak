import type { CollectionBeforeOperationHook, PayloadRequest, Where, WhereField } from "payload"

import { checkRole } from "@/access/utilities"
import { numberOf } from "@/utilities/number-of"

/** The products of which an option has such a SKU. */
async function withOption(req: PayloadRequest, sku: WhereField): Promise<number[]> {
  const { docs } = await req.payload.find({
    collection: "variants",
    depth: 0,
    draft: true,
    pagination: false,
    req,
    select: { product: true },
    where: { sku },
  })
  // An option outlives a product that is deleted for good.
  return docs.flatMap(({ product }) => numberOf(product) ?? [])
}

/** The same question, but that a product is found by the SKU of an option of its too. */
async function orByOption(req: PayloadRequest, where: Where): Promise<Where> {
  const { and, or, sku, ...rest } = where
  const own: Where[] = Object.keys(rest).length > 0 ? [rest] : []
  const each = (all: Where[]) => Promise.all(all.map((one) => orByOption(req, one)))
  if (and) own.push({ and: await each(and) })
  if (or) own.push({ or: await each(or) })
  // A list asks nothing of a field, and is refused (plugins/manyAtOnce.ts).
  if (sku && !Array.isArray(sku))
    own.push({ or: [{ sku }, { id: { in: await withOption(req, sku) } }] })
  return { and: own }
}

/**
 * Has whoever runs the store find a product by the SKU of one of its options as well (CAT-29). Payload's search of a
 * list reads the product's own fields alone, and a product with options has no SKU of its own. It holds for what is
 * done to all that was found too, such as a bulk edit.
 */
export const findByOptionsSku: CollectionBeforeOperationHook = async ({ args, req }) => {
  if ("where" in args && args.where && checkRole(["admin"], req.user))
    args.where = await orByOption(req, args.where)
}
