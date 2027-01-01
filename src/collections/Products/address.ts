import type { FieldHook } from "payload"

import { inDraftsToo, saysTaken } from "@/fields/only-one"
import { nameInAddress } from "@/fields/slug"
import { addressFor } from "@/lib/data/offers"
import { takenBy } from "@/lib/data/taken"
import { spelt } from "@/lib/product-address"
import type { Product } from "@/payload-types"
import { numberOf } from "@/utilities/number-of"

/** Gives a product that is saved without an address one that nothing else has (CAT-24). */
const offerAddress: FieldHook<Product> = async ({ data, operation, originalDoc, req, value }) => {
  // A change that says nothing of the address leaves the product its own.
  if (value === undefined && operation === "update") return
  if (typeof value === "string" && value.trim()) return
  // Shoppers have had this one, and it changes at the store owner's word alone (CAT-23).
  if (originalDoc?._status === "published" && originalDoc.slug) return originalDoc.slug
  const { title, craft, itemType, sku } = { ...originalDoc, ...data }
  return addressFor(req, {
    id: originalDoc?.id,
    title: title ?? "",
    craft: numberOf(craft),
    itemType: numberOf(itemType),
    sku: sku ?? null,
  })
}

/**
 * The name that a product has in its address. The form offers one that is made from its title, and so does a save
 * without one. Nothing else has it (CAT-24).
 */
export const address = nameInAddress({
  slugify: ({ valueToSlugify }) =>
    typeof valueToSlugify === "string" ? spelt(valueToSlugify) || valueToSlugify : undefined,
  refine: (field) =>
    inDraftsToo(
      {
        ...field,
        admin: {
          ...field.admin,
          components: { afterInput: ["@/components/admin/offers#AddressOffer"] },
          description:
            "Where shoppers find the product, as in /products/indigo-saree. It is made from the title until you type another.",
        },
        hooks: {
          ...field.hooks,
          // A copy has the same title, and gets an address of its own as it is saved.
          beforeDuplicate: [() => null],
          beforeValidate: [...(field.hooks?.beforeValidate ?? []), offerAddress],
        },
      },
      async ({ originalDoc, req, value }) => {
        const title = await takenBy(req, {
          list: "products",
          id: originalDoc?.id,
          field: field.name,
          value,
        })
        return title === null ? null : saysTaken(title, "address")
      }
    ),
})
