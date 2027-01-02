import type { Field, RelationshipFieldManyValidation } from "payload"
import { relationship } from "payload/shared"

// The shop plugin's own fields that make the options of a product, as the store owner reads them (CAT-69).

const WHAT_FOR =
  "Options are for the same piece in another size, or with and without something, such as a blouse piece. They differ in one thing, such as Size or Blouse piece, and never in two at once. The same design in another colour or pattern is a product of its own, with its own card, photographs and name, since a search doesn't read options."
const ONE_ALONE =
  "The options of a product differ in one thing alone, such as Size. Keep one of these, and take the others away."

/**
 * The kinds of choice stay a list, as the plugin keeps and reads them. So a product that has two from before keeps both
 * until the store owner takes one away: it can't be published until then, and a refused save changes nothing.
 */
const oneKind: RelationshipFieldManyValidation = (value, options) =>
  (value?.length ?? 0) > 1 ? ONE_ALONE : relationship(value, options)

function asOption(field: Field): Field | null {
  if (!("name" in field)) return null
  if (field.name === "enableVariants" && field.type === "checkbox")
    return {
      ...field,
      label: "Sold as options",
      admin: { ...field.admin, description: WHAT_FOR },
    }
  if (field.name === "variantTypes" && field.type === "relationship" && field.hasMany)
    return { ...field, label: "What its options differ in", validate: oneKind }
  return field.name === "variants" && field.type === "join" ? { ...field, label: "Options" } : null
}

/** Those fields, apart from the product's others. */
export function withoutOptions(fields: Field[]) {
  const options = fields.flatMap((field) => asOption(field) ?? [])
  if (options.length !== 3) throw new Error("The shop plugin gives its options another way now")
  return { options, others: fields.filter((field) => asOption(field) === null) }
}
