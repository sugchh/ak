import type { PayloadRequest } from "payload"

import type { Saved } from "@/lib/panel-checks"
import { inheritedWords, isRead } from "@/lib/product"
import {
  afterDraftOfOption,
  afterSave,
  told,
  type Known,
  type Named,
  type ToldOfProduct,
} from "@/lib/told"
import type { Place, Reason, Verdict } from "@/lib/verdict"
import { inLine, namesOnWay, wayTo } from "@/lib/way-to-field"

import { labelIn } from "./label"
import { refusedToPublish } from "./refused"
import { newestOf, verdictsNow } from "./verdicts"

// What the admin panel is told of a product, in the names of its own forms (CAT-10 and CAT-12). Each label is read from
// the config that Payload draws the forms from, so a field that is renamed or moved is named rightly by itself.

const FORMS: Readonly<Record<Exclude<Place["list"], "products">, string>> = {
  variants: "The option’s own form",
  media: "The photograph’s own form",
}

/** Gives each reason the names of the admin panel that is asked for. */
export const namesIn =
  (req: PayloadRequest) =>
  ({ of, row, at, says }: Reason): Named => {
    const { fields } = req.payload.collections[at.list].config
    const way = wayTo(fields, at.path) ?? []
    const wordsOf = (label: unknown) => labelIn(label, req)
    // A row of a list is what the field is of, and no place in the form.
    const rows = namesOnWay(
      way.filter(({ row }) => row),
      wordsOf
    )
    const names = namesOnWay(
      way.filter(({ row }) => !row),
      wordsOf
    )
    return {
      of: of ?? (inLine(rows) || null),
      ...(row && { row }),
      label: names.at(-1) ?? at.path,
      where: at.list === "products" ? inLine(names.slice(0, -1)) : FORMS[at.list],
      at,
      says,
    }
  }

/** What is known of a product now, by the verdict on its newest version. */
async function known(req: PayloadRequest, id: number, newest: Verdict): Promise<Known> {
  const published = (await verdictsNow(req)).get(id)
  if (!published) return { kind: "unpublished", newest }
  return newest.state === "draft"
    ? { kind: "redrafted", published, draft: newest }
    : { kind: "published", published }
}

/** What Publish would refuse in a draft of an option. */
async function refusedInOption(req: PayloadRequest, id: number): Promise<Reason[]> {
  const option = await req.payload.findByID({
    collection: "variants",
    id,
    depth: 0,
    disableErrors: true,
    draft: true,
    req,
  })
  const refused = option ? await refusedToPublish(req, "variants", option) : []
  return refused.map(({ path, message }) => ({ at: { list: "variants", id, path }, says: message }))
}

/** What the form's panel says of a product, and the form of an option of it; or null. */
export async function toldOf(req: PayloadRequest, id: number): Promise<ToldOfProduct | null> {
  const newest = await newestOf(req, id)
  if (!newest) return null
  const now = await known(req, id, newest.verdict)
  return { ...told(now, namesIn(req)), inherited: inheritedWords(newest.product) }
}

/** What the admin panel says once a product, or an option of one, is saved. */
export async function afterSaveOf(req: PayloadRequest, saved: Saved): Promise<string | null> {
  const { id, product, _status } = saved
  if (product !== undefined && _status === "draft")
    return afterDraftOfOption(await refusedInOption(req, id), namesIn(req))
  const of = product === undefined ? id : isRead(product) ? product.id : product
  const newest = await newestOf(req, of)
  return newest && afterSave(await known(req, of, newest.verdict), namesIn(req))
}
