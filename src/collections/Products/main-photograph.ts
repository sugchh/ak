import type { Field } from "payload"

/** The column of the admin panel's list that shows each product's main photograph (CAT-26). No form draws it. */
export const mainPhotograph: Field = {
  name: "mainPhotograph",
  type: "ui",
  label: "Photograph",
  admin: {
    components: { Cell: "@/components/admin/photograph-cell#PhotographCell" },
    disableBulkEdit: true,
  },
}
