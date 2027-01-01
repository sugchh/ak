import type { Block } from "payload"

export const MediaBlock: Block = {
  slug: "mediaBlock",
  interfaceName: "MediaBlock",
  fields: [
    {
      name: "media",
      type: "upload",
      admin: { description: "Shown across the page, with its caption under it." },
      relationTo: "media",
      required: true,
    },
  ],
}
