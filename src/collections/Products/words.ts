import type { Field } from "payload"

/** The product's name. It stands over the form's tabs. */
export const title: Field = { name: "title", type: "text", required: true }

/** What the product's page says of it in the store owner's own words. */
export const words: Field[] = [
  {
    name: "subtitle",
    type: "text",
    admin: {
      description:
        "A short line under the title, such as: A many-coloured floral pallu on magenta. Leave it empty for none.",
    },
  },
  {
    name: "description",
    type: "textarea",
    admin: {
      description: "What a shopper sees and holds. An empty line starts a new paragraph.",
      rows: 6,
    },
  },
]
