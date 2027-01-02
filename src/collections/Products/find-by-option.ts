import type { CollectionBeforeOperationHook, PayloadRequest, Where, WhereField } from "payload"

import { checkRole } from "@/access/utilities"
import { PUBLISHED } from "@/lib/data/verdicts"
import { inheritedBy } from "@/lib/product"
import type { Variant } from "@/payload-types"
import { numberOf } from "@/utilities/number-of"

/** A filter that finds a product by what one of its options has in the field too. */
type ByOption = (req: PayloadRequest, asked: WhereField) => Promise<Where>

/** The products that they are options of. An option outlives a product that is deleted for good. */
const productsOf = (options: readonly Pick<Variant, "product">[]) =>
  options.flatMap(({ product }) => numberOf(product) ?? [])

/** Payload's search of a list reads the product's own fields alone, and one with options has no SKU of its own. */
const bySku: ByOption = async (req, sku) => {
  const { docs } = await req.payload.find({
    collection: "variants",
    depth: 0,
    draft: true,
    pagination: false,
    req,
    select: { product: true },
    where: { sku },
  })
  return { or: [{ sku }, { id: { in: productsOf(docs) } }] }
}

/** By the size that holds for something that is sold: an option's own, or the product's while one takes it from there. */
const bySize: ByOption = async (req, size) => {
  const read = async (where: Where) => {
    const { docs } = await req.payload.find({
      collection: "variants",
      depth: 0,
      pagination: false,
      req,
      select: { product: true, sizes: true },
      where,
    })
    return docs
  }
  const takesIt = (option: Pick<Variant, "sizes">) => inheritedBy(option).has("sizes")
  const options = await read(PUBLISHED)
  const found = await read({ and: [PUBLISHED, { "sizes.centimetres": size }] })
  const isOwnRead = {
    or: [
      { enableVariants: { not_equals: true } },
      { id: { in: productsOf(options.filter(takesIt)) } },
      { id: { not_in: productsOf(options) } },
    ],
  }
  const own = productsOf(found.filter((option) => !takesIt(option)))
  return {
    or: [
      { and: [{ "sizes.centimetres": size }, isOwnRead] },
      { and: [{ enableVariants: { equals: true } }, { id: { in: own } }] },
    ],
  }
}

const FIELDS = new Map([
  ["sku", bySku],
  ["sizes.centimetres", bySize],
])

/** The same question, with each of those fields asked of the options too. */
async function askOptionsToo(req: PayloadRequest, where: Where): Promise<Where> {
  const and = Object.entries(where).map(async ([key, asked]): Promise<Where> => {
    if (Array.isArray(asked))
      return { [key]: await Promise.all(asked.map((one) => askOptionsToo(req, one))) }
    return (await FIELDS.get(key)?.(req, asked)) ?? { [key]: asked }
  })
  return { and: await Promise.all(and) }
}

/**
 * Has whoever runs the store find a product by what its options hold as well: by a SKU of theirs (CAT-29), and by a size
 * that holds for one of them (CAT-8). It holds for what is done to all that was found too, such as a bulk edit.
 */
export const findByOption: CollectionBeforeOperationHook = async ({ args, req }) => {
  if ("where" in args && args.where && checkRole(["admin"], req.user))
    args.where = await askOptionsToo(req, args.where)
}
