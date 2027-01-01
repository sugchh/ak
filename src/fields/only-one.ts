import {
  ValidationError,
  type FieldHook,
  type FieldHookArgs,
  type TextField,
  type TextFieldSingleValidation,
  type TypeWithID,
} from "payload"

import { takenBy } from "@/lib/data/taken"

/** What the form says of a value that another document of the list has already (CAT-52). */
export const saysTaken = (title: string, what: string) =>
  `“${title}” has this ${what} already. Type another.`

/** Refuses a value that another document of the list has in the same field, and names that one. */
export const onlyOne =
  (what: string, isRight: TextFieldSingleValidation): TextFieldSingleValidation =>
  async (value, options) => {
    const right = await isRight(value, options)
    if (right !== true || !value) return right
    // By the field's own name: Payload's form gives no path, though its types say so.
    const { collectionSlug: list, id, name: field, req } = options
    const title = await takenBy(req, { list, id, field, value })
    return title === null || saysTaken(title, what)
  }

/** What a save changes, as a hook of a field is told of it, with the value that is there. */
type Change = Omit<FieldHookArgs<TypeWithID & Record<string, unknown>, unknown>, "value"> &
  Readonly<{ value: string }>

/**
 * The same field, which refuses what another has already in a draft too. Payload saves a draft without its checks, and
 * the two would only learn of each other as the second is published.
 */
export const inDraftsToo = (
  field: TextField,
  whyNot: (change: Change) => Promise<string | null>
): TextField => {
  const refuse: FieldHook<TypeWithID & Record<string, unknown>> = async (change) => {
    const { data, req } = change
    const value: unknown = change.value
    if (data?.["_status"] !== "draft" || typeof value !== "string" || !value) return
    const message = await whyNot({ ...change, value })
    if (message === null) return
    const label = field.label || field.name
    throw new ValidationError({ errors: [{ label, message, path: field.name }] }, req.t)
  }
  return {
    ...field,
    hooks: { ...field.hooks, beforeChange: [...(field.hooks?.beforeChange ?? []), refuse] },
  }
}
