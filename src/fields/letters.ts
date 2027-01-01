import type { TextField, TextFieldSingleValidation } from "payload"
import { text } from "payload/shared"

type Letters = Readonly<{
  name: string
  label: string
  description: string
  /** What it may be, in capitals. */
  shape: RegExp
  /** What the form says to any other. */
  says: string
}>

/** Capital letters that a SKU is made of: the word of a craft, or the code of an item type (CAT-2, CAT-19). */
export const capitals = ({ name, label, description, shape, says }: Letters): TextField => {
  const validate: TextFieldSingleValidation = (value, options) => {
    const filled = text(value, options)
    return filled === true && value ? shape.test(value) || says : filled
  }
  return {
    name,
    type: "text",
    label,
    admin: { description },
    hooks: {
      beforeValidate: [
        ({ value }: { value?: unknown }): unknown =>
          typeof value === "string" ? value.trim().toUpperCase() : value,
      ],
    },
    required: true,
    validate,
  }
}
