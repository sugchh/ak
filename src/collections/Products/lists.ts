import type { Field } from "payload"

/** Fills in what products of the chosen craft share, from one of the last of them (CAT-20). */
const copyFrom: Field = {
  name: "copyFrom",
  type: "ui",
  admin: {
    components: { Field: "@/components/admin/copy-from#CopyFrom" },
    disableBulkEdit: true,
    disableListColumn: true,
    position: "sidebar",
  },
}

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
  copyFrom,
  {
    name: "category",
    type: "relationship",
    admin: { position: "sidebar", sortOptions: "title" },
    relationTo: "categories",
  },
]
