import type {
  CollectionAfterChangeHook,
  Field,
  GlobalAfterChangeHook,
  PayloadRequest,
  Plugin,
  SanitizedConfig,
  TypeWithID,
} from "payload"

import { checkRole } from "@/access/utilities"
import { IN_RUPEES } from "@/fields/amount"
import { isObject } from "@/utilities/deepMerge"

const LAST_CHANGE = "@/components/admin/last-change#LastChangeLine"
/** Where the names of a list's or a setting's recorded fields stand in its config. */
const RECORDED = "recorded"

/** The settings of which each detail is recorded. Of any other, and of a list, the amounts and the counts are. */
const WHOLE = new Set(["business"])
/** The lists whose amounts nobody types: the store works them out. */
const WORKED_OUT = new Set(["carts", "orders", "transactions"])

type IsRecorded = (field: Field) => boolean
const each: IsRecorded = () => true
const amountOrCount: IsRecorded = (field) =>
  field.type === "number"
    ? field.name === "inventory" || field.admin?.components?.Field === IN_RUPEES.Field
    : // A list inside a form is recorded as one, for whatever stands in it.
      field.type === "array" && field.fields.some(holdsOne)
const holdsOne: IsRecorded = (field) =>
  amountOrCount(field) || ("fields" in field && field.fields.some(holdsOne))

/** The field, and each one inside it, with who last changed it under each that is recorded, whose paths it names. */
function withLastChange(field: Field, isRecorded: IsRecorded, paths: string[], over = ""): Field {
  const inside = (fields: Field[], under = over) =>
    fields.map((one) => withLastChange(one, isRecorded, paths, under))
  if (field.type === "tabs") {
    const tabs = field.tabs.map((tab) => ({
      ...tab,
      fields: inside(tab.fields, "name" in tab && tab.name ? `${over}${tab.name}.` : over),
    }))
    return { ...field, tabs }
  }
  if (field.type === "row" || field.type === "collapsible")
    return { ...field, fields: inside(field.fields) }
  if (field.type === "group")
    return {
      ...field,
      fields: inside(field.fields, "name" in field ? `${over}${field.name}.` : over),
    }
  if (field.type === "ui" || field.type === "join" || !isRecorded(field)) return field
  paths.push(`${over}${field.name}`)
  const own: unknown = field.admin?.components
  const before: unknown = isObject(own) ? own["afterInput"] : undefined
  const afterInput: unknown[] = [
    ...(Array.isArray(before) ? (before as unknown[]) : []),
    LAST_CHANGE,
  ]
  const admin = { ...field.admin, components: { ...field.admin?.components, afterInput } }
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the same field, with a part in a place that each field with a value has
  return { ...field, admin } as Field
}

/** What stands at a path such as "parcel.grams". */
const at = (data: unknown, path: string): unknown =>
  path.split(".").reduce((value, name) => (isObject(value) ? value[name] : undefined), data)
const isSame = (one: unknown, other: unknown) =>
  JSON.stringify(one ?? null) === JSON.stringify(other ?? null)

type Changed = Readonly<{
  of: string
  document?: number | string
  paths: string[]
  before: unknown
  now: unknown
  req: PayloadRequest
}>

/** Writes down who changed each of those fields whose value isn't what it was. */
async function record({ of, document, paths, before, now, req }: Changed) {
  const { user } = req
  const by = checkRole(["admin"], user) && user ? user.name?.trim() || user.email : "The store"
  for (const field of paths.filter((path) => !isSame(at(before, path), at(now, path))))
    await req.payload.create({
      collection: "changes",
      data: { of, document: document === undefined ? null : String(document), field, by },
      req,
    })
}

/**
 * Keeps who changed a price, a stock count or a Business detail, and when, and shows it under the field (CAT-49). It
 * finds them by itself: each amount that somebody types and each count of stock, in every list and setting, and the
 * whole of Business details. So one that a later step brings is recorded too. It stands after the shop plugin.
 */
export const recordChangesPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => {
    if (WORKED_OUT.has(collection.slug)) return collection
    const paths: string[] = []
    const fields = collection.fields.map((field) => withLastChange(field, amountOrCount, paths))
    if (paths.length === 0) return collection
    const recordIt: CollectionAfterChangeHook<TypeWithID> = ({ data, doc, previousDoc, req }) =>
      record({ of: collection.slug, document: doc.id, paths, before: previousDoc, now: data, req })
    return {
      ...collection,
      custom: { ...collection.custom, [RECORDED]: paths },
      fields,
      hooks: {
        ...collection.hooks,
        afterChange: [...(collection.hooks?.afterChange ?? []), recordIt],
      },
    }
  }),
  globals: (config.globals ?? []).map((global) => {
    const paths: string[] = []
    const isRecorded = WHOLE.has(global.slug) ? each : amountOrCount
    const fields = global.fields.map((field) => withLastChange(field, isRecorded, paths))
    if (paths.length === 0) return global
    const recordIt: GlobalAfterChangeHook = ({ data, previousDoc, req }) =>
      record({ of: global.slug, paths, before: previousDoc, now: data, req })
    return {
      ...global,
      custom: { ...global.custom, [RECORDED]: paths },
      fields,
      hooks: { ...global.hooks, afterChange: [...(global.hooks?.afterChange ?? []), recordIt] },
    }
  }),
})

/** The paths of the recorded fields of a list or a setting. */
export function recordedFieldsOf(
  { collections, globals }: SanitizedConfig,
  slug: string
): string[] {
  const kept = [...collections, ...globals].find((one) => one.slug === slug)
  const paths: unknown = kept?.custom?.[RECORDED]
  return Array.isArray(paths) ? paths.filter((path) => typeof path === "string") : []
}
