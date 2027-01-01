import type { TextField, TextFieldSingleValidation } from "payload"
import { text } from "payload/shared"

import { onlyOne } from "./only-one"

type Letters = Readonly<{
  name: string
  /** What the form calls it when another document has the same: "word". */
  what: string
  label: string
  description: string
  /** What it may be, in capitals. */
  shape: RegExp
  /** What the form says to any other. */
  says: string
}>

const inCapitals = (value: unknown): unknown =>
  typeof value === "string" ? value.trim().toUpperCase() : value

/**
 * Capital letters that a SKU is made of: the word of a craft, or the code of an item type (CAT-2, CAT-19). No two of a
 * list share them (CAT-52).
 */
export const capitals = ({ name, what, label, description, shape, says }: Letters): TextField => {
  const isShaped: TextFieldSingleValidation = (value, options) => {
    const filled = text(value, options)
    return filled === true && value ? shape.test(value) || says : filled
  }
  return {
    name,
    type: "text",
    label,
    admin: { description },
    hooks: {
      beforeValidate: [({ value }: { value?: unknown }): unknown => inCapitals(value)],
    },
    required: true,
    validate: onlyOne(what, isShaped),
  }
}
