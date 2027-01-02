import type { Place } from "@/lib/verdict"

// How a field of the admin panel is named in an address, such as /admin/collections/products/7#field-parcel__grams:
// by the id that Payload gives it in its form. components/admin/open-field.tsx opens the field that an address names.

/** The id of a field in its form. */
export const fieldId = (path: string) => `field-${path.replaceAll(".", "__")}`

/** The path of the field that an address names after its "#", or null. */
export const fieldNamedBy = (hash: string) =>
  hash.startsWith("#field-") ? hash.slice("#field-".length).replaceAll("__", ".") : null

/** The address of a field, in the admin panel that stands at `admin`. */
export const fieldAddress = (admin: string, { list, id, path }: Place) =>
  `${admin}/collections/${list}/${id}#${fieldId(path)}`

/** Where the admin panel lists the products that are published and hidden, after its own address. */
export const HIDDEN_PRODUCTS = "/collections/products/hidden"

/**
 * What narrows the list of products to those of which something is sold without a size, or with one that is missing or 0
 * (CAT-8), as Payload's list writes its filters into its address. collections/Products/find-by-option.ts has it ask the
 * options too.
 */
export const WITHOUT_SIZE = [
  ["sizes.centimetres", "exists", "false"],
  ["sizes.centimetres", "less_than_equal", "0"],
]
  .map(([field, is, value], at) => `where[or][${at}][and][0][${field}][${is}]=${value}`)
  .join("&")
