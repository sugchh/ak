import {
  APIError,
  commitTransaction,
  initTransaction,
  killTransaction,
  NotFound,
  type Endpoint,
  type Field,
  type PayloadRequest,
} from "payload"

import { forOwner } from "@/endpoints/own"
import { waitForDocument } from "@/lib/data/one-at-a-time"
import { isObject } from "@/utilities/is-object"
import { numberOf } from "@/utilities/number-of"

const WRONG = "Type how many there are: a whole number, 0 or more."

/** The shop plugin's fields of a product, with its count as one that the list of products can change (CAT-29). */
export const withCountInList = (fields: Field[]): Field[] =>
  fields.map((field) => {
    if (field.type !== "number" || field.name !== "inventory") return field
    const components = {
      ...field.admin?.components,
      Cell: "@/components/admin/count-cell#CountCell",
    }
    const description =
      "Shown on the product's page once only a few are left, as in 3 left in this batch."
    return { ...field, label: "Stock count", admin: { ...field.admin, components, description } }
  })

/** The count that the list sends, once it is known to be one. */
async function countIn(req: PayloadRequest): Promise<number> {
  const body: unknown = await req.json?.()
  const count = isObject(body) ? body["count"] : undefined
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
    throw new APIError(WRONG, 400, null, true)
  return count
}

/**
 * Saves the count of one product, from the list of products (CAT-29). A save by Payload's own address would publish
 * the newest draft with it, or hide a product that has one. How many are left is true of both, so both take it here,
 * in one step. The form's own rules hold: the check for an old tab, the record of who changed it, and the drawing of
 * the pages that say what is for sale.
 */
export const saveCount: Endpoint = {
  path: "/:id/count",
  method: "patch",
  handler: forOwner(async (req) => {
    const { payload } = req
    const id = numberOf(req.routeParams?.["id"])
    if (id === undefined) throw new NotFound(req.t)
    const product = { collection: "products", id, req } as const
    const inventory = await countIn(req)
    await initTransaction(req)
    try {
      await waitForDocument(req, product.collection, id)
      const asked = { depth: 0, overrideAccess: false } as const
      const newest = await payload.findByID({ ...product, ...asked, draft: true })
      const isDraft = newest._status === "draft"
      // What a shopper gets, under a newer draft. A product that nobody has published has the count there too.
      if (isDraft) await payload.db.updateOne({ ...product, data: { inventory }, returning: false })
      const saved = await payload.update({
        ...product,
        ...asked,
        data: { inventory },
        draft: isDraft,
      })
      await commitTransaction(req)
      return Response.json({ count: saved.inventory, updatedAt: saved.updatedAt })
    } catch (error) {
      await killTransaction(req)
      throw error
    }
  }),
}
