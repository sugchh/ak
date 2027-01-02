import type { CollectionConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { publicAccess } from "@/access/publicAccess"
import { capitals } from "@/fields/letters"
import { shown } from "@/fields/shown"
import { nameInAddress } from "@/fields/slug"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { refuseWhileUsed } from "@/hooks/refuseWhileUsed"

/** What a product can be as an object, such as a saree or a diary. Each product is one (CAT-2). */
export const ItemTypes: CollectionConfig = {
  slug: "itemTypes",
  labels: { singular: "Item type", plural: "Item types" },
  access: { create: adminOnly, delete: adminOnly, read: publicAccess, update: adminOnly },
  admin: {
    group: "Ecommerce",
    defaultColumns: ["title", "plural", "skuCode"],
    useAsTitle: "title",
  },
  fields: [
    {
      name: "title",
      type: "text",
      label: "Name",
      ...shown(
        "Shown in Shop by type, in the filters, and among a product's facts, such as Diary.",
        60
      ),
      required: true,
    },
    {
      name: "plural",
      type: "text",
      ...shown("Shown after a number, as in 9 diaries.", 60),
      required: true,
    },
    capitals({
      name: "skuCode",
      what: "code",
      label: "SKU code",
      description: "Three letters in the middle of each SKU, such as SAR in KANTHA-SAR-001.",
      shape: /^[A-Z]{3}$/,
      says: "Type three letters, such as SAR.",
    }),
    {
      name: "everydayNames",
      type: "text",
      label: "Everyday names",
      admin: {
        description:
          "What shoppers also call it, such as notebook for diary. Search finds it by each.",
      },
      hasMany: true,
    },
    {
      name: "photograph",
      type: "upload",
      admin: {
        description:
          "Shown in Shop by type. Without one, its newest product's photograph shows there.",
      },
      relationTo: "media",
    },
    nameInAddress(),
  ],
  hooks: {
    afterChange: [redrawLinks],
    beforeDelete: [refuseWhileUsed("itemType")],
    afterDelete: [redrawLinksWithout],
  },
}
