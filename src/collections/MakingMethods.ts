import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { shown } from "@/fields/shown"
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
      ...shown("Shown among a product's facts, such as Hand embroidered.", 40),
      required: true,
    },
  ],
  hooks: { beforeDelete: [refuseWhileUsed("makingMethod")] },
}
