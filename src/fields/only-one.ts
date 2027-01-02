import {
  ValidationError,
  type FieldHook,
  type FieldHookArgs,
  type TextField,
  type TextFieldSingleValidation,
  type TypeWithID,
} from "payload"

import { whyTaken } from "@/lib/data/taken"
import { numberOf } from "@/utilities/number-of"

/** Refuses a value that another document of the list has in the same field, and names that one. */
export const onlyOne =
  (what: string, isRight: TextFieldSingleValidation): TextFieldSingleValidation =>
  async (value, options) => {
    const right = await isRight(value, options)
    if (right !== true || !value) return right
    // By the field's own name: Payload's form gives no path, though its types say so.
    const { collectionSlug: list, id, name: field, req } = options
    return (await whyTaken(req, { list, id: numberOf(id), field, value, what })) ?? true
  }

/** What a save changes, as a hook of a field is told of it, with the value that is there. */
type Change = Omit<FieldHookArgs<TypeWithID & Record<string, unknown>, unknown>, "value"> &
  Readonly<{ value: string }>
/** Why this field can't have what is saved in it, or null. */
type WhyNot = (field: TextField, change: Change) => Promise<string | null>

/** The same question as `onlyOne` asks, of a draft. */
export const takenInDraft =
  (what: string): WhyNot =>
  ({ name: field }, { collection, originalDoc, req, value }) =>
    whyTaken(req, { list: collection?.slug, id: numberOf(originalDoc?.id), field, value, what })

/**
 * The same field, which refuses what another has already in a draft too. Payload saves a draft without its checks, and
 * the two would only learn of each other as the second is published. A version that is brought back as a draft says
 * that it is published, as it was.
 */
export const inDraftsToo = (field: TextField, whyNot: WhyNot): TextField => {
  const refuse: FieldHook<TypeWithID & Record<string, unknown>> = async (change) => {
    const { context, data, req } = change
    const value: unknown = change.value
    const isDraft = data?.["_status"] === "draft" || context["isRestoringVersion"] === true
    if (!isDraft || typeof value !== "string" || !value) return
    const message = await whyNot(field, { ...change, value })
    if (message === null) return
    const label = field.label || field.name
    throw new ValidationError({ errors: [{ label, message, path: field.name }] }, req.t)
  }
  return {
    ...field,
    hooks: { ...field.hooks, beforeChange: [...(field.hooks?.beforeChange ?? []), refuse] },
  }
}
