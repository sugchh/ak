import type { Block } from "payload"

export const MediaBlock: Block = {
  slug: "mediaBlock",
  interfaceName: "MediaBlock",
  fields: [
    {
      name: "media",
      type: "upload",
      // Not `required`: a photograph that is deleted would keep its page from being published again (CAT-58).
      admin: {
        description:
          "Shown across the page, with its caption under it. Nothing stands there without one.",
      },
      relationTo: "media",
    },
  ],
}
