import {
  APIError,
  type CollectionBeforeDeleteHook,
  type PayloadRequest,
  type WhereField,
} from "payload"

import { waitToDelete } from "@/lib/data/one-at-a-time"

/** The fields of a product that name what it is chosen from, each with what the store owner calls one of them. */
const NAMES = {
  craft: "craft",
  itemType: "item type",
  category: "category",
  materials: "material",
  makingMethod: "making method",
} as const

type Field = keyof typeof NAMES
const ALL = { depth: 0, pagination: false, trash: true } as const

/**
 * The products that have it, in every state: published or a draft, in the trash or not. One that is published may have
 * a newer draft that differs, and each of the two counts. What a draft was made with, and has no more, counts for
 * nothing, since nobody would find it there.
 */
async function productsWith(req: PayloadRequest, field: Field, id: number | string) {
  const isIt: WhereField = { equals: id }
  const [published, newest] = [
    await req.payload.find({
      collection: "products",
      where: { and: [{ _status: { equals: "published" } }, { [field]: isIt }] },
      select: {},
      req,
      ...ALL,
    }),
    await req.payload.findVersions({
      collection: "products",
      where: { and: [{ latest: { equals: true } }, { [`version.${field}`]: isIt }] },
      select: { parent: true },
      req,
      ...ALL,
    }),
  ]
  return new Set([
    ...published.docs.map((doc) => doc.id),
    ...newest.docs.map(({ parent }) => parent),
  ])
}

/**
 * Keeps what a product is chosen from while one has it in this field, and says how many do (CAT-30). It holds for the
 * admin panel, for Payload's API and for the store's own code, one by one and in bulk.
 */
export const refuseWhileUsed =
  (field: Field): CollectionBeforeDeleteHook =>
  async ({ collection, id, req }) => {
    // A product that is being saved with it is counted too, and none can take it from here on.
    await waitToDelete(req, collection.slug, id)
    const { size } = await productsWith(req, field, id)
    if (size === 0) return
    const many = size === 1 ? "1 product has" : `${size} products have`
    throw new APIError(
      `${many} this ${NAMES[field]}, so it can’t be deleted. Drafts and products in the trash count too.`,
      409,
      null,
      true
    )
  }
