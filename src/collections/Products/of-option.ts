import type { Field } from "payload"

import { included, notIncluded, sizes } from "./facts"
import { parcel } from "./selling"

/**
 * What an option may have of its own, in the same fields as the product has them (CAT-70). What is left empty takes the
 * product's: `heldBy` in lib/product.ts says how. The lists come last, since they grow.
 */
export const ofOption: Field[] = [
  { ...parcel, admin: { ...parcel.admin, description: "This option as it is packed." } },
  sizes,
  included,
  notIncluded,
]
