import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { claimsField } from "@/fields/claims"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { METHOD_CLAIMS } from "@/lib/claims"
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
    claimsField({
      claims: METHOD_CLAIMS,
      description:
        "A product may say that it is hand painted, say, only while its making method backs the words. Each of these backs “handmade” too. Leave it empty for a method that isn’t by hand.",
    }),
  ],
  // What a method backs decides which products shoppers see, and so which links the frame shows.
  hooks: {
    afterChange: [redrawLinks],
    beforeDelete: [refuseWhileUsed("makingMethod")],
    afterDelete: [redrawLinksWithout],
  },
}
