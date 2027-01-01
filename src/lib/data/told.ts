import type { Field, LabelFunction, PayloadRequest, StaticLabel } from "payload"

import { isRead } from "@/lib/product"
import { afterSave, told, type Known, type Named, type Told } from "@/lib/told"
import type { Place, Reason } from "@/lib/verdict"

import { newestVerdict, verdictsNow } from "./verdicts"

// What the admin panel is told of a product, in the names of its own forms (CAT-10 and CAT-12). Each label is read from
// the config that Payload draws the forms from, so a field that is renamed or moved is named rightly by itself.

type Label = LabelFunction | StaticLabel | false | undefined

/** Payload's own way to write a label: as words, as words for each language, or as what its translations say. */
const wordsOf = (label: Label, { i18n, t }: PayloadRequest): string => {
  if (typeof label === "function") return label({ i18n, t })
  return typeof label === "object" ? (label["en"] ?? "") : label || ""
}

/** The labels from the tab or the group that holds a field down to its own, or null where the field isn't. */
function labelsTo(
  fields: readonly Field[],
  path: readonly string[],
  req: PayloadRequest
): string[] | null {
  const [name, ...rest] = path
  for (const field of fields) {
    if (field.type === "tabs") {
      for (const tab of field.tabs) {
        const isNamed = "name" in tab
        if (isNamed && tab.name !== name) continue
        const inside = labelsTo(tab.fields, isNamed ? rest : path, req)
        if (inside) return [wordsOf(tab.label, req), ...inside]
      }
    } else if ("name" in field && field.name) {
      if (field.name !== name) continue
      const own = "label" in field ? wordsOf(field.label, req) : ""
      // A row of a list is named by its number, which has no label.
      const inner = field.type === "array" ? rest.slice(1) : rest
      const inside = inner.length > 0 && "fields" in field && labelsTo(field.fields, inner, req)
      return inside ? [own, ...inside] : [own]
    } else if ("fields" in field) {
      const inside = labelsTo(field.fields, path, req)
      if (inside) return "label" in field ? [wordsOf(field.label, req), ...inside] : inside
    }
  }
  return null
}

const FORMS: Readonly<Record<Exclude<Place["list"], "products">, string>> = {
  variants: "The option’s own form",
  media: "The photograph’s own form",
}

/** Gives each reason the names of the admin panel that is asked for. */
export const namesIn =
  (req: PayloadRequest) =>
  ({ of, at, says }: Reason): Named => {
    const { fields } = req.payload.collections[at.list].config
    const labels = labelsTo(fields, at.path.split("."), req) ?? [at.path]
    const holders = labels.slice(0, -1).filter(Boolean)
    return {
      of: of ?? null,
      label: labels.at(-1) ?? at.path,
      where: at.list === "products" ? holders.join(" › ") : FORMS[at.list],
      at,
      says,
    }
  }

/** What is known of a product now, or null when the store holds none of that number. */
async function known(req: PayloadRequest, id: number): Promise<Known | null> {
  const newest = await newestVerdict(req, id)
  if (!newest) return null
  const live = (await verdictsNow(req)).get(id) ?? null
  return { live, newest: live && newest.state !== "draft" ? null : newest }
}

/** What the form's panel says of a product, or null. */
export async function toldOf(req: PayloadRequest, id: number): Promise<Told | null> {
  const now = await known(req, id)
  return now && told(now, namesIn(req))
}

/** What the admin panel says once a product, or an option of one, is saved. */
export async function afterSaveOf(
  req: PayloadRequest,
  saved: Readonly<{ id: number; product?: number | { id: number }; _status?: unknown }>
): Promise<string | null> {
  const { id, product, _status } = saved
  if (product !== undefined && _status === "draft")
    return "Saved as a draft. Shoppers don’t see this option until you publish it"
  const now = await known(req, product === undefined ? id : isRead(product) ? product.id : product)
  return now && afterSave(now, namesIn(req))
}
