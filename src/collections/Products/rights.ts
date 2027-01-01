import type { Field } from "payload"

/** Under which terms the store shows a photograph that isn't its own. Most are, so it starts folded (CAT-20). */
export const rights: Field = {
  type: "collapsible",
  label: "Licence and credit",
  admin: { initCollapsed: true },
  fields: [
    {
      name: "licence",
      type: "text",
      admin: {
        description:
          "Only for a photograph that isn't the store's own, such as: CC BY-SA 4.0. Up to 200 letters.",
      },
      maxLength: 200,
    },
    {
      name: "credit",
      type: "text",
      admin: {
        description: "Who took it, as the licence asks for it to be written. Up to 200 letters.",
      },
      maxLength: 200,
    },
  ],
}
