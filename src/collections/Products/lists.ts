import type { Field } from "payload"

/** Where the product belongs: its craft, its item type and its category, one of each, beside the form. */
export const lists: Field[] = [
  {
    name: "craft",
    type: "relationship",
    admin: { position: "sidebar", sortOptions: "title" },
    relationTo: "crafts",
  },
  {
    name: "itemType",
    type: "relationship",
    label: "Item type",
    admin: { position: "sidebar", sortOptions: "title" },
    relationTo: "itemTypes",
  },
  {
    name: "category",
    type: "relationship",
    admin: { position: "sidebar", sortOptions: "title" },
    relationTo: "categories",
  },
]
