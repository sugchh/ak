import type { CollectionBeforeOperationHook, PayloadRequest, Where, WhereField } from "payload"

import { checkRole } from "@/access/utilities"
import { isObject } from "@/utilities/is-object"
import { numberOf } from "@/utilities/number-of"

const isFilter = (asked: Where[] | WhereField): asked is WhereField => isObject(asked)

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

/**
 * The same question, but that a product is found by the SKU of an option of its too. What is no filter is handed on as it
 * came, and Payload refuses it: a question without it would find every product, also for a deletion.
 */
async function orByOption(req: PayloadRequest, where: Where): Promise<Where> {
  const { and, or, sku, ...rest } = where
  const own: Where[] = Object.keys(rest).length > 0 ? [rest] : []
  const each = (all: Where[]) => Promise.all(all.map((one) => orByOption(req, one)))
  if (and) own.push({ and: await each(and) })
  if (or) own.push({ or: await each(or) })
  if (sku !== undefined)
    own.push(
      isFilter(sku) ? { or: [{ sku }, { id: { in: await withOption(req, sku) } }] } : { sku }
    )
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
