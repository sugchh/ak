import type { LabelFunction, PayloadRequest } from "payload"

import { isObject } from "@/utilities/deepMerge"

/** Payload calls each label that is a function with its translations. */
const isLabelFunction = (label: unknown): label is LabelFunction => typeof label === "function"

/**
 * The words of a label of Payload's config, which are written out, in several languages, or made by its translations.
 * The admin panel is in English. What only holds fields, such as a row, has none.
 */
export function labelIn(label: unknown, { i18n, t }: PayloadRequest): string {
  const words: unknown = isLabelFunction(label) ? label({ i18n, t }) : label
  const inEnglish = isObject(words) ? words["en"] : words
  return typeof inEnglish === "string" ? inEnglish : ""
}
