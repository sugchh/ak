import configPromise from "@payload-config"
import { draftMode } from "next/headers"
import { getPayload } from "payload"
import { cache } from "react"

/**
 * The product with this name in its address, with its photographs, its options and what it is chosen from, or null. A
 * visitor gets the published one, and the admin panel's preview the newest draft.
 */
export const readProduct = cache(async (slug: string) => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayload({ config: configPromise })
  const { docs } = await payload.find({
    collection: "products",
    depth: 1,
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
