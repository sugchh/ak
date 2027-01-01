import type { Field, PayloadRequest, Plugin } from "payload"
import { relationship, richText, text, upload } from "payload/shared"

import { linkProblem, type Holder } from "@/fields/leads-nowhere"
import { validateAddress } from "@/fields/link"
import { listInWords } from "@/lib/copy"
import { isObject } from "@/utilities/deepMerge"

import { mapFields } from "./map-fields"

// What a page of the store needs before it is published: a heading, alt text for each photograph, and links that lead
// somewhere (CAT-67). Each is a check of the field itself. So the form marks it beside its own "required", a draft is
// saved without any, and a field that the form doesn't show is left alone.

/** What a check is told beside the value, as far as these read it. */
type Options = Readonly<{
  data?: unknown
  siblingData?: unknown
  event?: "onChange" | "submit"
  id?: number | string
  req: PayloadRequest
}>
/** What is wrong, or null. */
type Check = (value: unknown, options: Options) => Promise<string | null> | string | null

const wordsAt = (data: unknown, name: string) => {
  const words = isObject(data) ? data[name] : undefined
  return typeof words === "string" ? words : ""
}

/** A page that is taken out of the store needs nothing. What is typed after a refused press is checked again. */
const isPublished = ({ data, event }: Options) =>
  event !== "submit" || wordsAt(data, "_status") === "published"

const holderOf = ({ data, id, req }: Options): Holder => {
  const name = wordsAt(data, "slug")
  return { req, id, path: name && `/${name}` }
}

/** What the form says of a page without its heading, by what the field is called there, such as "Title". */
const headingOf =
  (label: string): Check =>
  (value) =>
    typeof value === "string" && value.trim()
      ? null
      : `Type the ${label.toLowerCase()}. It is the page’s heading.`

/** What the form says of the photographs of these numbers that say nothing of what they show. */
const altText: Check = async (value, { req }) => {
  const ids = [value].flat().map((one) => (isObject(one) ? one["id"] : one))
  const { docs } = await req.payload.find({
    collection: "media",
    depth: 0,
    pagination: false,
    req,
    select: { alt: true, filename: true },
    where: { id: { in: ids.filter((id) => id != null) } },
  })
  const names = docs.filter(({ alt }) => !alt?.trim()).map(({ filename }) => `“${filename}”`)
  if (names.length === 0) return null
  const [says, open] = names.length === 1 ? ["has", "the photograph"] : ["have", "each photograph"]
  return `${listInWords(names)} ${says} no alt text. Open ${open} and write what it shows.`
}

const typedLink: Check = (url, options) =>
  linkProblem(wordsAt(options.siblingData, "label"), { url }, holderOf(options))
const chosenLink: Check = (reference, options) =>
  linkProblem(wordsAt(options.siblingData, "label"), { reference }, holderOf(options))

/** Each part of a text from the editor, however deep. */
const partsOf = (node: unknown): Record<string, unknown>[] => {
  if (!isObject(node)) return []
  const inside: unknown = node["children"]
  return [node, ...(Array.isArray(inside) ? inside.flatMap(partsOf) : [])]
}
const wordsOf = (node: unknown) =>
  partsOf(node)
    .map((part) => wordsAt(part, "text"))
    .join("")

/** The links of a text, and the photographs in it. */
const writtenWords: Check = async (value, options) => {
  const parts = partsOf(isObject(value) ? value["root"] : undefined)
  const problems: (string | null)[] = []
  for (const part of parts) {
    const fields: unknown = part["fields"]
    if (part["type"] === "upload" && part["relationTo"] === "media")
      problems.push(await altText(part["value"], options))
    if ((part["type"] !== "link" && part["type"] !== "autolink") || !isObject(fields)) continue
    const to =
      fields["linkType"] === "internal" ? { reference: fields["doc"] } : { url: fields["url"] }
    problems.push(await linkProblem(wordsOf(part), to, holderOf(options)))
  }
  return problems.filter((problem) => problem !== null).join(" ") || null
}

/** Payload's own check of a field, or the one that the field has in its place. */
const ownCheck = { relationship, richText, text, upload }
type Checked = Extract<Field, { type: keyof typeof ownCheck }>

/** The field with a check more, as it is published. A heading's own goes first, since it says more than "required". */
function withCheck(field: Checked, check: Check, isFirst = false): Field {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- a check of Payload's gives true or what is wrong, whatever the kind of its field
  const before = (field.validate ?? ownCheck[field.type]) as unknown as (
    value: unknown,
    options: Options
  ) => Promise<string | true> | string | true
  const validate = async (value: unknown, options: Options): Promise<string | true> => {
    const problem = async () => (isPublished(options) ? await check(value, options) : null)
    if (isFirst) return (await problem()) ?? before(value, options)
    const verdict = await before(value, options)
    return verdict === true && value != null ? ((await problem()) ?? true) : verdict
  }

  return { ...field, validate }
}

/** The fields, each with the check that it needs. */
const whole = (fields: Field[]): Field[] =>
  mapFields(fields, (field, _, inside) => {
    switch (field.type) {
      case "text":
        if (field.custom?.["isHeading"] === true)
          return withCheck(
            field,
            headingOf(typeof field.label === "string" ? field.label : field.name),
            true
          )
        return field.validate === validateAddress ? withCheck(field, typedLink) : field
      case "relationship":
        return field.custom?.["isLink"] === true ? withCheck(field, chosenLink) : field
      case "upload":
        return field.relationTo === "media" ? withCheck(field, altText) : field
      case "richText":
        return withCheck(field, writtenWords)
      // What holds fields of its own. A new kind that Payload brings has to be named here or below.
      case "array":
      case "blocks":
      case "collapsible":
      case "group":
      case "row":
      case "tabs":
        return inside()
      // None of them is a heading, a photograph or a link.
      case "checkbox":
      case "code":
      case "date":
      case "email":
      case "join":
      case "json":
      case "number":
      case "point":
      case "radio":
      case "select":
      case "textarea":
      case "ui":
        return field
    }
  })

type Kept = Readonly<{ versions?: unknown }>
/** Whether it is a page that saves itself as a draft (collections/versions.ts): one that the store owner writes. */
export const isWritten = ({ versions }: Kept) =>
  isObject(versions) && isObject(versions["drafts"]) && Boolean(versions["drafts"]["autosave"])

/**
 * Keeps each page that the store owner writes from being published while it has no heading, a photograph without alt
 * text or a link that leads nowhere. It takes each list and setting that saves itself as a draft, so the articles and
 * the home have it as they come. What the heading is, the field says by `custom: { isHeading: true }`.
 */
export const wholeToPublishPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) =>
    isWritten(collection) ? { ...collection, fields: whole(collection.fields) } : collection
  ),
  globals: (config.globals ?? []).map((global) =>
    isWritten(global) ? { ...global, fields: whole(global.fields) } : global
  ),
})
