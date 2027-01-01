import type { Field } from "payload"

import { shown } from "@/fields/shown"

/** Under which terms the store shows a photograph that isn't its own. Most are, so it starts folded (CAT-20). */
export const rights: Field = {
  type: "collapsible",
  label: "Licence and credit",
  admin: { initCollapsed: true },
  fields: [
    {
      name: "licence",
      type: "text",
      ...shown("Only for a photograph that isn't the store's own, such as: CC BY-SA 4.0.", 200),
    },
    {
      name: "credit",
      type: "text",
      ...shown("Who took it, as the licence asks for it to be written.", 200),
    },
  ],
}
