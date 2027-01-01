import type { LexicalRichTextAdapter } from "@payloadcms/richtext-lexical"
import {
  flattenAllFields,
  type FlattenedBlocksField,
  type FlattenedField,
  type PayloadRequest,
  type RichTextField,
} from "payload"

// Which photographs the store uses, and where (CAT-58). The places are read from Payload's config, so a new field that
// takes a photograph is counted by itself, in whatever list, setting, block or rich text it stands.

const MEDIA = "media"

type Filled = Readonly<Record<string, unknown>>
const isFilled = (value: unknown): value is Filled => typeof value === "object" && value !== null
const rowsOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

/** The photograph that a field chose, which is its number, or the whole of it once Payload has read it. */
function numberOf(chosen: unknown): number[] {
  const id = isFilled(chosen) ? chosen["id"] : chosen
  return typeof id === "number" ? [id] : []
}

/** The photographs that a field chose. One that may take things from several lists says which list each is from. */
const chosenIn = (relationTo: unknown, value: unknown): number[] =>
  [value].flat().flatMap((each: unknown) => {
    if (!Array.isArray(relationTo)) return relationTo === MEDIA ? numberOf(each) : []
    return isFilled(each) && each["relationTo"] === MEDIA ? numberOf(each["value"]) : []
  })

/** The fields of the block that a row is, among those that its field takes. */
function fieldsOfBlock(field: FlattenedBlocksField, row: unknown, { payload }: PayloadRequest) {
  const slug = isFilled(row) && row["blockType"]
  // A field may name a block that the whole config shares, in place of holding it.
  const known = [
    ...field.blocks,
    ...(field.blockReferences ?? []),
    ...(payload.config.blocks ?? []),
  ]
  const block = known.find((each) => typeof each === "object" && each.slug === slug)
  return typeof block === "object" ? block.flattenedFields : []
}

// The store's editor is Lexical's everywhere, and Lexical's adapter is the one that has such a config.
const isLexical = (editor: RichTextField["editor"]): editor is LexicalRichTextAdapter =>
  typeof editor === "object" && "editorConfig" in editor

/** The photographs in a part of a rich text: the part itself, what its own fields hold, and the parts within it. */
function inWords(field: RichTextField, part: unknown, req: PayloadRequest): number[] {
  if (!isFilled(part)) return []
  const { type, version, relationTo, value, fields, children } = part
  const itself = relationTo === MEDIA ? numberOf(value) : []
  const own =
    typeof type === "string" && typeof version === "number" && isLexical(field.editor)
      ? field.editor.editorConfig.features.getSubFields?.get(type)?.({
          node: { ...part, type, version },
          req,
        })
      : null
  return [
    ...itself,
    ...(own ? photographsIn(flattenAllFields({ fields: own }), fields, req) : []),
    ...rowsOf(children).flatMap((each) => inWords(field, each, req)),
  ]
}

/** Whether a list or a setting can hold a photograph at all. A rich text might, by what its editor is given. */
export const takesPhotographs = (fields: readonly FlattenedField[]): boolean =>
  fields.some(
    (field) =>
      field.type === "richText" ||
      ("relationTo" in field && [field.relationTo].flat().includes(MEDIA)) ||
      ("flattenedFields" in field && takesPhotographs(field.flattenedFields)) ||
      (field.type === "blocks" &&
        (Boolean(field.blockReferences?.length) ||
          field.blocks.some((block) => takesPhotographs(block.flattenedFields))))
  )

/** The numbers of the photographs that a document holds, or a part of one, by its fields. */
export function photographsIn(
  fields: readonly FlattenedField[],
  data: unknown,
  req: PayloadRequest
): number[] {
  if (!isFilled(data)) return []
  return fields.flatMap((field) => {
    const value = data[field.name]
    switch (field.type) {
      case "upload":
      case "relationship":
        return chosenIn(field.relationTo, value)
      case "group":
      case "tab":
        return photographsIn(field.flattenedFields, value, req)
      case "array":
        return rowsOf(value).flatMap((row) => photographsIn(field.flattenedFields, row, req))
      case "blocks":
        return rowsOf(value).flatMap((row) =>
          photographsIn(fieldsOfBlock(field, row, req), row, req)
        )
      case "richText":
        return isFilled(value) ? inWords(field, value["root"], req) : []
      // They hold words, a number, a date or a choice, and a join shows what another list holds.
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
      case "text":
      case "textarea":
        return []
    }
  })
}
