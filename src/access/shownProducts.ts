import type { Access } from "payload"

import { checkRole } from "@/access/utilities"
import { shownProducts } from "@/lib/data/verdicts"

// Who reads a product and its options, by a page or by Payload's own API. A shopper reads what lib/verdict.ts lets
// them see (CAT-7). Whoever asks can name the trash and the drafts in the address, so those conditions are written out
// here too: the newest draft of a product that shoppers see is none of theirs.

const published = [{ _status: { equals: "published" } }, { deletedAt: { exists: false } }]

/** Lets an admin read all, and anyone else what is of the products that shoppers see, by the field that names them. */
const adminOrOfShown =
  (field: "id" | "product"): Access =>
  async ({ req }) =>
    checkRole(["admin"], req.user) || {
      and: [{ [field]: { in: await shownProducts(req) } }, ...published],
    }

export const adminOrShownProduct = adminOrOfShown("id")
export const adminOrShownOption = adminOrOfShown("product")
