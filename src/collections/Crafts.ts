import type { CollectionConfig, FieldHook } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { adminOrPublishedStatus } from "@/access/adminOrPublishedStatus"
import { capitals } from "@/fields/letters"
import { validateAddress } from "@/fields/link"
import { nameInAddress } from "@/fields/slug"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { refuseWhileUsed } from "@/hooks/refuseWhileUsed"
import type { Craft } from "@/payload-types"

import { savesItself } from "./versions"

/** The words for a craft's pieces, as they start: "Kantha pieces". */
const piecesOf = (title: string) => `${title.trim()} pieces`

/** They follow the craft's name until the store owner types others, and again once those are emptied. */
const startFromName: FieldHook<Craft, string | null | undefined, Partial<Craft>> = ({
  value,
  siblingData,
  originalDoc,
}) => {
  const isOwn = value?.trim() && value !== piecesOf(originalDoc?.title ?? "")
  // A change may come without the name.
  const title = siblingData.title ?? originalDoc?.title
  return isOwn || !title ? value : piecesOf(title)
}

/** The craft traditions that the store sells. Each product belongs to one (CAT-2, CRF-10). */
export const Crafts: CollectionConfig = {
  slug: "crafts",
  access: {
    create: adminOnly,
    delete: adminOnly,
    read: adminOrPublishedStatus,
    readVersions: adminOnly,
    update: adminOnly,
  },
  admin: {
    group: "Ecommerce",
    defaultColumns: ["title", "place", "skuWord", "_status"],
    useAsTitle: "title",
  },
  fields: [
    {
      name: "title",
      type: "text",
      label: "Name",
      custom: { isHeading: true },
      required: true,
    },
    {
      name: "spellings",
      type: "text",
      admin: {
        description: "Other ways to write it, such as Dhokra for Dokra. Search finds it by each.",
      },
      hasMany: true,
    },
    {
      name: "pieces",
      type: "text",
      label: "Words for its pieces",
      admin: {
        description:
          'They start from the name, as in "Kantha pieces". Type others where that reads badly, such as "thread and bead jewellery".',
      },
      hooks: { beforeValidate: [startFromName] },
    },
    capitals({
      name: "skuWord",
      label: "Word for SKUs",
      description:
        "What the SKU of each of its products starts with, such as KANTHA in KANTHA-SAR-001.",
      shape: /^[A-Z]{3,10}$/,
      says: "Type 3 to 10 letters, such as KANTHA.",
    }),
    {
      name: "place",
      type: "text",
      admin: { description: "Where the craft is at home, such as Birbhum, West Bengal." },
      required: true,
    },
    {
      name: "summary",
      type: "textarea",
      admin: { description: "What the craft is, in one sentence." },
      required: true,
    },
    { name: "story", type: "richText" },
    {
      name: "sources",
      type: "array",
      admin: { description: "Where the story's facts come from." },
      fields: [
        { name: "title", type: "text", required: true },
        { name: "publisher", type: "text", required: true },
        { name: "url", type: "text", label: "Address", required: true, validate: validateAddress },
        { name: "readOn", type: "date", label: "Read on" },
      ],
    },
    {
      name: "photographs",
      type: "upload",
      admin: { description: "Up to three, the large one first." },
      hasMany: true,
      maxRows: 3,
      relationTo: "media",
    },
    {
      name: "thread",
      type: "select",
      admin: { description: "The line that is drawn for this craft.", isClearable: false },
      defaultValue: "running_stitch",
      options: [
        { label: "Running stitch", value: "running_stitch" },
        { label: "Beaded cord", value: "beaded_cord" },
      ],
      required: true,
    },
    nameInAddress(),
  ],
  hooks: {
    afterChange: [redrawLinks],
    beforeDelete: [refuseWhileUsed("craft")],
    afterDelete: [redrawLinksWithout],
  },
  versions: savesItself,
}
