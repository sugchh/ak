import type { Asking } from "./answered"
import { shownProducts } from "./verdicts"

/** The lists whose documents may move, each with the folder of their addresses. */
const FOLDERS = { products: "/products" } as const
export type Moving = keyof typeof FOLDERS

/** The address of a document of one of them, by the name that it has there. */
export const addressIn = (list: Moving, name: string) => `${FOLDERS[list]}/${name}`

/**
 * Where a shopper finds today what was once published at this address, or null. Nothing is said of a document that no
 * shopper may see. Whoever asks has looked for a document at the address itself first, since a later one may have it.
 */
export async function addressNow(
  { payload, req }: Asking,
  address: string
): Promise<string | null> {
  const first = { depth: 0, limit: 1, pagination: false, ...(req && { req }) } as const
  const { docs: kept } = await payload.find({
    collection: "oldAddresses",
    where: { address: { equals: address } },
    ...first,
  })
  const leadsTo = kept[0]?.leadsTo
  if (!leadsTo) return null
  const { docs } = await payload.find({
    collection: leadsTo.relationTo,
    overrideAccess: false,
    select: { slug: true },
    where: {
      and: [
        { id: { equals: leadsTo.value } },
        { _status: { equals: "published" } },
        // Whoever runs the store reads a hidden one too, and the address is for shoppers.
        { id: { in: await shownProducts(req ?? { payload }) } },
      ],
    },
    ...first,
  })
  const now = docs[0] && addressIn(leadsTo.relationTo, docs[0].slug)
  return now && now !== address ? now : null
}
