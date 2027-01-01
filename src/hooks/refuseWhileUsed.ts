import { APIError, type CollectionBeforeDeleteHook } from "payload"

import { waitToDelete } from "@/lib/data/one-at-a-time"
import { whoHas } from "@/lib/data/who-has"

/** The fields of a product that name what it is chosen from, each with what the store owner calls one of them. */
const NAMES = {
  craft: "craft",
  itemType: "item type",
  category: "category",
  materials: "material",
  makingMethod: "making method",
} as const

type Field = keyof typeof NAMES

/**
 * Keeps what a product is chosen from while one has it in this field, and says how many do (CAT-30). It holds for the
 * admin panel, for Payload's API and for the store's own code, one by one and in bulk.
 */
export const refuseWhileUsed =
  (field: Field): CollectionBeforeDeleteHook =>
  async ({ collection, id, req }) => {
    // A product that is being saved with it is counted too, and none can take it from here on.
    await waitToDelete(req, collection.slug, id)
    const { size } = new Set(
      (await whoHas(req, "products", field, { equals: id })).map((product) => product.id)
    )
    if (size === 0) return
    const many = size === 1 ? "1 product has" : `${size} products have`
    throw new APIError(
      `${many} this ${NAMES[field]}, so it can’t be deleted. Drafts and products in the trash count too.`,
      409,
      null,
      true
    )
  }
