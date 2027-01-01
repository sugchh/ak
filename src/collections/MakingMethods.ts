import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { refuseWhileUsed } from "@/hooks/refuseWhileUsed"

/** How products are made. The store owner adds each method that a product needs. */
export const MakingMethods: CollectionConfig = {
  slug: "makingMethods",
  labels: { singular: "Making method", plural: "Making methods" },
  access: { create: adminOnly, delete: adminOnly, read: publicAccess, update: adminOnly },
  admin: { group: "Ecommerce", useAsTitle: "title" },
  fields: [
    {
      name: "title",
      type: "text",
      label: "Name",
      admin: { description: "Such as Hand embroidered." },
      required: true,
    },
  ],
  hooks: { beforeDelete: [refuseWhileUsed("makingMethod")] },
}
