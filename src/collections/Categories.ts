import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { shown } from "@/fields/shown"
import { nameInAddress } from "@/fields/slug"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { refuseWhileUsed } from "@/hooks/refuseWhileUsed"

/** The broad kinds of product, such as Textiles. Each product is in one (CAT-2). */
export const Categories: CollectionConfig = {
  slug: "categories",
  access: {
    create: adminOnly,
    delete: adminOnly,
    read: publicAccess,
    update: adminOnly,
  },
  admin: {
    useAsTitle: "title",
    group: "Ecommerce",
  },
  fields: [
    {
      name: "title",
      type: "text",
      label: "Name",
      ...shown("Shown in the menu and the filters, and as the heading of the category's page.", 40),
      required: true,
    },
    nameInAddress(),
  ],
  hooks: {
    afterChange: [redrawLinks],
    beforeDelete: [refuseWhileUsed("category")],
    afterDelete: [redrawLinksWithout],
  },
}
