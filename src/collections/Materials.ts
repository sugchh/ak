import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { shown } from "@/fields/shown"
import { refuseWhileUsed } from "@/hooks/refuseWhileUsed"

/** What products are made of. The store owner adds each material that a product needs. */
export const Materials: CollectionConfig = {
  slug: "materials",
  access: { create: adminOnly, delete: adminOnly, read: publicAccess, update: adminOnly },
  admin: { group: "Ecommerce", useAsTitle: "title" },
  fields: [
    {
      name: "title",
      type: "text",
      label: "Name",
      ...shown("Shown among a product's facts: one material alone, such as Cotton.", 40),
      required: true,
    },
  ],
  hooks: { beforeDelete: [refuseWhileUsed("materials")] },
}
