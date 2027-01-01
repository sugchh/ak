import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { claimsField } from "@/fields/claims"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { MATERIAL_CLAIMS } from "@/lib/claims"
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
    claimsField({
      claims: MATERIAL_CLAIMS,
      description:
        "A product may call itself silk or cotton only while one of its materials backs the word. Leave it empty for one that names a kind alone, such as Textile.",
    }),
  ],
  // What a material backs decides which products shoppers see, and so which links the frame shows.
  hooks: {
    afterChange: [redrawLinks],
    beforeDelete: [refuseWhileUsed("materials")],
    afterDelete: [redrawLinksWithout],
  },
}
