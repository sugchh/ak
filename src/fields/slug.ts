import {
  slugField,
  type FieldHook,
  type TextField,
  type TextFieldSingleValidation,
  type TypeWithID,
} from "payload"
import { text } from "payload/shared"

import { onlyOne } from "./only-one"

const lower: FieldHook<TypeWithID, unknown> = ({ value }) =>
  typeof value === "string" ? value.toLowerCase() : value
const isText: TextFieldSingleValidation = (value, options) => text(value, options)
/** A copy has its title, and an address beside the other's. */
const besideIt = ({ value }: { value?: unknown }): unknown =>
  typeof value === "string" && value ? `${value}-copy` : value

type Options = Omit<NonNullable<Parameters<typeof slugField>[0]>, "overrides"> & {
  /** What one list wants of its own field besides. */
  refine?: (field: TextField) => TextField
}

/**
 * The name that a document has in its address: Payload's own field, in small letters however it is typed,
 * since the store opens an address with capitals in small letters (src/proxy.ts). No two of a list share one (CAT-52).
 * The store holds them to that, and not the database: there the first address of a draft stays taken after the draft
 * has another, and the refusal names nobody.
 */
export const nameInAddress = ({ refine = (field) => field, ...options }: Options = {}) =>
  slugField({
    ...options,
    disableUnique: true,
    overrides: (row) => ({
      ...row,
      fields: row.fields.map((field) =>
        // Payload's text field takes several texts too, and this one takes one.
        field.type === "text" && !field.hasMany
          ? refine({
              ...field,
              admin: { ...field.admin, disableBulkEdit: true },
              hooks: { beforeDuplicate: [besideIt], beforeValidate: [lower] },
              validate: onlyOne("address", isText),
            })
          : field
      ),
    }),
  })
