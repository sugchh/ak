import type { FieldHook, TextField, TextFieldSingleValidation } from "payload"
import { text } from "payload/shared"

import { inDraftsToo, onlyOne, takenInDraft } from "./only-one"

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

/** Marks a request that makes a copy, whose own letters somebody has to type yet. */
const COPIES = "copiesLetters"
const none: FieldHook = ({ context }) => {
  context[COPIES] = true
  return null
}

/**
 * Capital letters that a SKU is made of: the word of a craft, or the code of an item type (CAT-2, CAT-19). No two of a
 * list share them (CAT-52). So a copy has none, and each save of it asks for its own: that is why the field isn't
 * `required`, which Postgres would hold the copy itself to.
 */
export const capitals = ({ name, what, label, description, shape, says }: Letters): TextField => {
  const isShaped: TextFieldSingleValidation = (value, options) => {
    const filled = text(value, options)
    if (filled !== true) return filled
    return value ? shape.test(value) || says : options.req.context[COPIES] === true || says
  }
  return inDraftsToo(
    {
      name,
      type: "text",
      label,
      admin: {
        components: { afterInput: ["@/components/admin/why-not#WhyNot"] },
        description,
        // No two may share them, so several would never get one in one go.
        disableBulkEdit: true,
      },
      hooks: {
        beforeDuplicate: [none],
        beforeValidate: [({ value }: { value?: unknown }): unknown => inCapitals(value)],
      },
      validate: onlyOne(what, isShaped),
    },
    takenInDraft(what)
  )
}
