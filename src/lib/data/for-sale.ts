import type { Payload, Where } from "payload"

/**
 * What "for sale" means, wherever the store asks it of its products: a published product with one left to
 * buy, and of a product with options, a published option with one left. What a product had in stock before
 * it got its options counts for nothing. Ask it as a visitor, with the access rules on, which leave out a
 * product that is hidden from the store (access/shownProducts.ts).
 */
export const IS_FOR_SALE: Where = {
  and: [
    { _status: { equals: "published" } },
    {
      or: [
        {
          and: [{ enableVariants: { not_equals: true } }, { inventory: { greater_than: 0 } }],
        },
        {
          and: [
            { enableVariants: { equals: true } },
            { "variants._status": { equals: "published" } },
            { "variants.inventory": { greater_than: 0 } },
            { "variants.deletedAt": { exists: false } },
          ],
        },
      ],
    },
  ],
}

/** The lists that a product belongs to, by its field for each. */
type Belongs = "category" | "craft" | "itemType"

/** What has a product for sale in one of them, by its number: no link, menu or list shows another (FRM-3). */
export async function forSaleBy(payload: Payload, field: Belongs): Promise<Set<number>> {
  const { values } = await payload.findDistinct({
    collection: "products",
    depth: 0,
    field,
    overrideAccess: false,
    where: IS_FOR_SALE,
  })
  const ids = values.map((value: Partial<Record<Belongs, unknown>>) => value[field])
  return new Set(ids.filter((id) => typeof id === "number"))
}
