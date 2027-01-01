import type { Field } from "payload"

import { shown } from "@/fields/shown"

/** The product's name. It stands over the form's tabs. */
export const title: Field = {
  name: "title",
  type: "text",
  admin: { description: "Shown as the heading of the product's page, and on its card." },
  required: true,
}

/** What the product's page says of it in the store owner's own words. */
export const words: Field[] = [
  {
    name: "subtitle",
    type: "text",
    ...shown(
      "Shown on the product's page, under its title: a short line, such as: A many-coloured floral pallu on magenta. Leave it empty for none.",
      120
    ),
  },
  {
    name: "description",
    type: "textarea",
    admin: {
      description:
        "Shown on the product's page, under About this piece: what a shopper sees and holds. An empty line starts a new paragraph.",
      rows: 6,
    },
  },
]
