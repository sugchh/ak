import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { nobody } from "@/access/nobody"

/**
 * Each address that something was published at, with what it leads to for good (CAT-23). hooks/keepAddress.ts writes
 * them, and lib/data/old-addresses.ts reads them.
 */
export const OldAddresses: CollectionConfig = {
  slug: "oldAddresses",
  labels: { singular: "Old address", plural: "Old addresses" },
  access: { create: nobody, delete: nobody, read: adminOnly, update: nobody },
  admin: { hidden: true },
  fields: [
    { name: "address", type: "text", required: true, unique: true },
    { name: "leadsTo", type: "relationship", relationTo: ["products"] },
  ],
}
