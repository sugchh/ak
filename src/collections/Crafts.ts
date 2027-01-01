import type { CollectionConfig, FieldHook } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { adminOrPublishedStatus } from "@/access/adminOrPublishedStatus"
import { capitals } from "@/fields/letters"
import { validateAddress } from "@/fields/link"
import { shown } from "@/fields/shown"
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
      ...shown(
        "Shown on Crafts of India, as the heading of the craft's page, and on each of its products.",
        60
      ),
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
      ...shown(
        'Shown where its products are counted or linked to. They start from the name, as in "Kantha pieces". Type others where that reads badly, such as "thread and bead jewellery".',
        60
      ),
      hooks: { beforeValidate: [startFromName] },
    },
    capitals({
      name: "skuWord",
      what: "word",
      label: "Word for SKUs",
      description:
        "What the SKU of each of its products starts with, such as KANTHA in KANTHA-SAR-001.",
      shape: /^[A-Z]{3,10}$/,
      says: "Type 3 to 10 letters, such as KANTHA.",
    }),
    {
      name: "place",
      type: "text",
      ...shown(
        "Shown with the craft's name: where the craft is at home, such as Birbhum, West Bengal.",
        80
      ),
      required: true,
    },
    {
      name: "summary",
      type: "textarea",
      ...shown(
        "Shown on Crafts of India, under the craft's name: what the craft is, in one sentence.",
        160
      ),
      required: true,
    },
    {
      name: "story",
      type: "richText",
      admin: { description: "Shown on the craft's page. Its first paragraph opens the page." },
    },
    {
      name: "sources",
      type: "array",
      admin: { description: "Shown under the story, as links: where its facts come from." },
      fields: [
        {
          name: "title",
          type: "text",
          ...shown("Shown as the words of the link.", 120),
          required: true,
        },
        {
          name: "publisher",
          type: "text",
          ...shown("Shown after the link: who published it.", 80),
          required: true,
        },
        { name: "url", type: "text", label: "Address", required: true, validate: validateAddress },
        { name: "readOn", type: "date", label: "Read on" },
      ],
    },
    {
      name: "photographs",
      type: "upload",
      admin: {
        description:
          "Shown on the craft's page and on Crafts of India: up to three, the large one first.",
      },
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
