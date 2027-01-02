import type { Field } from "payload"

import { included, notIncluded, sizes } from "./facts"
import { parcelOf } from "./selling"

/** Says under a field what the product has there, while the option's own is empty (CAT-71). */
const LEFT = "@/components/admin/left-to-product#LeftToProduct"
const components = { afterInput: [LEFT] }

/**
 * What an option may have of its own, in the same fields as the product has them (CAT-70). What is left empty takes the
 * product's: `heldBy` in lib/product.ts says how. The lists come last, since they grow.
 */
export const ofOption: Field[] = [
  parcelOf("This option as it is packed.", LEFT),
  { ...sizes, admin: { ...sizes.admin, components } },
  { ...included, admin: { ...included.admin, components } },
  { ...notIncluded, admin: { ...notIncluded.admin, components } },
]
