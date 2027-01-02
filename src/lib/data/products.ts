import configPromise from "@payload-config"
import { getPayload } from "payload"
import { cache } from "react"

import { addressIn, nameAt } from "@/lib/folders"

import { isDraftShown } from "./draft-shown"
import { addressNow } from "./old-addresses"

/**
 * The product with this name in its address, with its photographs, its options and what it is chosen from, or null. A
 * visitor gets the published one, and the admin panel's preview the newest draft.
 */
export const readProduct = cache(async (slug: string) => {
  const draft = await isDraftShown()
  const payload = await getPayload({ config: configPromise })
  const { docs } = await payload.find({
    collection: "products",
    // One for its options, and one for what each of them is chosen by, such as Small.
    depth: 2,
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: {
      and: [{ slug: { equals: slug } }, ...(draft ? [] : [{ _status: { equals: "published" } }])],
    },
  })
  return docs[0] ?? null
})

/**
 * The address of the product that was published under this name before, or null. Where its page can't be opened now, as
 * with one that is hidden, that is a page not found like any other.
 */
export async function readMovedProduct(slug: string): Promise<string | null> {
  const payload = await getPayload({ config: configPromise })
  const address = await addressNow({ payload }, addressIn("products", slug))
  const name = address && nameAt("products", address)
  return name && (await readProduct(name)) ? address : null
}
