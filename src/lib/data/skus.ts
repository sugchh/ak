import type { PayloadRequest, WhereField } from "payload"

import { isRead } from "@/lib/product"
import { nextSku } from "@/lib/sku"
import { numberOf } from "@/utilities/number-of"

import { givenAway, isGivenAway } from "./given"
import { waitForNames } from "./one-at-a-time"
import { whoHas } from "./who-has"

// Which SKUs are in use, and by what. A product has one, or each of its options has one. A SKU is in use as it was
// published and as a newer draft has it, and in the trash too, since what lies there can come back.

/** A SKU, and the product that it is of. `option` is the option's number, or null for the product itself. */
type InUse = Readonly<{
  sku: string
  product: number
  option: number | null
  isPublished: boolean
}>

async function inUse(req: PayloadRequest, is: WhereField): Promise<InUse[]> {
  // One after the other, since they share the connection of the save that asks.
  const products = await whoHas(req, "products", "sku", is)
  const options = await whoHas(req, "variants", "sku", is)
  return [
    // Once a product has options, what it holds of its own means nothing, and no form shows it.
    ...products.flatMap(({ id, doc: { sku, enableVariants }, isPublished }) =>
      sku && !enableVariants ? [{ sku, product: id, option: null, isPublished }] : []
    ),
    // An option outlives a product that is deleted for good, and nobody can sell it or open its form.
    ...options.flatMap(({ id, doc, isPublished }) => {
      const product = numberOf(doc.product)
      return doc.sku && product !== undefined
        ? [{ sku: doc.sku, product, option: id, isPublished }]
        : []
    }),
  ]
}

/** What is saved: a product, or an option of one. A number that isn't there yet is undefined. */
export type Saved =
  | Readonly<{ kind: "product"; id: number | undefined }>
  | Readonly<{ kind: "option"; id: number | undefined; product: number | undefined }>

const isItself = (saved: Saved, by: InUse) =>
  saved.kind === "product"
    ? by.option === null && by.product === saved.id
    : by.option !== null && by.option === saved.id
/** A product and its options never get in each other's way: once it has options, it has no SKU of its own. */
const isOfOne = (saved: Saved, by: InUse) =>
  saved.kind === "product"
    ? by.product === saved.id
    : isItself(saved, by) || (by.option === null && by.product === saved.product)

/** What has it, as the form says it: “Indigo saree” has this SKU already, for its option Red. */
async function sayWho(req: PayloadRequest, { product, option }: InUse): Promise<string> {
  const asked = { depth: 1, disableErrors: true, draft: true, req, trash: true } as const
  const owner = await req.payload.findByID({
    collection: "products",
    id: product,
    select: { title: true, deletedAt: true },
    ...asked,
  })
  const its =
    option === null
      ? null
      : await req.payload.findByID({
          collection: "variants",
          id: option,
          select: { options: true, title: true },
          ...asked,
        })
  const values = (its?.options ?? []).filter(isRead).map(({ label }) => label)
  const named = its ? `, for its option ${values.join(", ") || its.title}` : ""
  const where = owner?.deletedAt ? ", which is in the trash," : ""
  return `“${owner?.title ?? product}”${where} has this SKU already${named}. Type another.`
}

/**
 * Why a product or an option can't have this SKU, or null while nothing else has it (CAT-52). Whichever is published
 * with it keeps it, whatever a draft asks for.
 */
export async function skuTaken(req: PayloadRequest, sku: string, saved: Saved) {
  await waitForNames(req)
  const all = await inUse(req, { equals: sku })
  if (all.some((by) => by.isPublished && isItself(saved, by))) return null
  const other = all.find((by) => !isOfOne(saved, by))
  if (other) return sayWho(req, other)
  return isGivenAway(req, `${saved.kind} sku ${sku}`, saved.id) ? givenAway("SKU") : null
}

/** The next free SKU of a craft and an item type, by what each of them starts with (CAT-19). */
export async function nextFreeSku(req: PayloadRequest, start: string) {
  return nextSku(
    start,
    (await inUse(req, { like: start })).map(({ sku }) => sku)
  )
}
