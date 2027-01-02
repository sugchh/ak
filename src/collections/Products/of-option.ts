import type { ArrayField, Field, SingleRelationshipField, TextField } from "payload"

import { included, notIncluded, sizes } from "./facts"
import { parcelOf } from "./selling"

/** Says under a field what the product has there, while the option's own is empty (CAT-71). */
const INHERITED = "@/components/admin/inherited#Inherited"
/** One of the product's lists, with that under it. */
const ofOwn = <List extends ArrayField | TextField>(list: List): List => ({
  ...list,
  admin: { ...list.admin, components: { afterInput: [INHERITED] } },
})

/**
 * What an option may have of its own, in the same fields as the product has them (CAT-70). What is left empty takes the
 * product's: `heldBy` in lib/product.ts says how. The lists come last, since they grow.
 */
export const ofOption: Field[] = [
  parcelOf("This option as it is packed.", INHERITED),
  ofOwn(sizes),
  ofOwn(included),
  ofOwn(notIncluded),
]

/** The shop plugin's field for what an option is chosen by, such as Small. */
const isValues = (field: Field): field is SingleRelationshipField =>
  field.type === "relationship" && typeof field.relationTo === "string" && field.name === "options"

/** The shop plugin's fields of an option, of which a reason can open that one too (CAT-12). */
export function withValuesToOpen(fields: Field[]): Field[] {
  if (!fields.some(isValues))
    throw new Error("The shop plugin gives the values of an option another way now")
  const components = { Field: "@/components/admin/option-values#OptionValues" }
  return fields.map((field) =>
    isValues(field) ? { ...field, admin: { ...field.admin, components } } : field
  )
}
