import type { LabelFunction, PayloadRequest } from "payload"

import { isRead } from "@/lib/product"
import { afterSave, told, type Known, type Named, type Told } from "@/lib/told"
import type { Place, Reason } from "@/lib/verdict"
import { wayTo } from "@/lib/way-to-field"

import { newestVerdict, verdictsNow } from "./verdicts"

// What the admin panel is told of a product, in the names of its own forms (CAT-10 and CAT-12). Each label is read from
// the config that Payload draws the forms from, so a field that is renamed or moved is named rightly by itself.

/** Payload calls each label that is a function with its translations. */
const isLabelFunction = (label: unknown): label is LabelFunction => typeof label === "function"

/**
 * Payload's own ways to write a label: as words, as words for each language, or as what its translations say. What only
 * holds fields, such as a row, has none.
 */
function wordsOf(label: unknown, { i18n, t }: PayloadRequest): string {
  const words: unknown = isLabelFunction(label) ? label({ i18n, t }) : label
  const inEnglish = typeof words === "object" && words && "en" in words ? words.en : words
  return typeof inEnglish === "string" ? inEnglish : ""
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
    const way = wayTo(fields, at.path) ?? []
    const labels = way.map(({ label }) => wordsOf(label, req))
    const holders = labels.slice(0, -1).filter(Boolean)
    return {
      of: of ?? null,
      label: labels.at(-1) || at.path,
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
