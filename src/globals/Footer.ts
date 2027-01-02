import type { GlobalConfig } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { frameLink } from "@/fields/frameLink"
import { shown } from "@/fields/shown"
import { redrawFrame } from "@/hooks/redrawFrame"

const ABOUT = { link: { type: "custom", label: "About the stall", url: "/about" } } as const

/** What a new store's footer starts with. The step that builds a page adds the links to it. */
export const FOOTER_START = {
  columns: [{ heading: "The stall", links: [ABOUT] }],
  signOff: "Phir milenge!",
  lastSentence: "Prices in rupees.",
}

export const Footer: GlobalConfig = {
  slug: "footer",
  access: {
    read: () => true,
    update: adminOnly,
  },
  fields: [
    {
      name: "columns",
      type: "array",
      label: "Columns of links",
      labels: { singular: "Column", plural: "Columns" },
      admin: {
        description:
          "Shown in the footer of every page. A link shows only while its page exists, and a column only while one of its links does.",
      },
      defaultValue: FOOTER_START.columns,
      fields: [
        { name: "heading", type: "text", ...shown("Shown over its links.", 40), required: true },
        {
          name: "links",
          type: "array",
          labels: { singular: "Link", plural: "Links" },
          fields: [frameLink()],
        },
      ],
    },
    {
      name: "legalLinks",
      type: "array",
      label: "Legal links",
      labels: { singular: "Link", plural: "Links" },
      admin: { description: "Shown in the footer's last line, beside the seller's names." },
      fields: [frameLink()],
    },
    {
      name: "signOff",
      type: "text",
      label: "Chalk line",
      ...shown(
        "Shown in the footer of every page, in green handwriting: a warm goodbye in Hinglish. Never a fact, a name or a price. Leave it empty for none.",
        24
      ),
      defaultValue: FOOTER_START.signOff,
    },
    {
      name: "lastSentence",
      type: "text",
      label: "Last sentence",
      ...shown(
        "Shown last in the footer's last line, after the GSTIN. Leave it empty for none.",
        60
      ),
      defaultValue: FOOTER_START.lastSentence,
    },
  ],
  hooks: { afterChange: [redrawFrame] },
}
