import type { Access, Where } from "payload"

import { checkRole } from "@/access/utilities"

// Who reads a product and its options, by a page or by Payload's own API. A shopper reads what is published. Whoever
// asks can name the trash and the drafts in the address, so each condition is written out here.

const published: Where[] = [{ _status: { equals: "published" } }, { deletedAt: { exists: false } }]
/** The same of the product that an option belongs to. An option is published by itself, and its title says both. */
const ofPublished: Where[] = [
  { "product._status": { equals: "published" } },
  { "product.deletedAt": { exists: false } },
]

const adminOr =
  (and: Where[]): Access =>
  ({ req: { user } }) =>
    checkRole(["admin"], user) || { and }

export const adminOrShownProduct = adminOr(published)
export const adminOrShownOption = adminOr([...published, ...ofPublished])
