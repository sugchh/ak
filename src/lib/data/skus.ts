import type { PayloadRequest, WhereField } from "payload"

import { isRead } from "@/lib/product"
import { nextSku } from "@/lib/sku"
import { numberOf } from "@/utilities/number-of"

import { waitForNames } from "./one-at-a-time"

// Which SKUs are in use, and by what. A product has one, or each of its options has one. A SKU is in use as it was
// published and as a newer draft has it, and in the trash too, since what lies there can come back.

/** A SKU, and the product that it is of. `option` is the option's number, or null for the product itself. */
type InUse = Readonly<{ sku: string; product: number; option: number | null }>

async function inUse(req: PayloadRequest, sku: WhereField): Promise<InUse[]> {
  const { payload } = req
  const found: InUse[] = []
  // One after the other, since they share the connection of the save that asks.
  for (const draft of [false, true]) {
    const asked = { depth: 0, draft, pagination: false, req, trash: true, where: { sku } } as const
    const products = await payload.find({
      collection: "products",
      select: { sku: true, enableVariants: true },
      ...asked,
    })
    // Once a product has options, what it holds of its own means nothing, and no form shows it.
    for (const { id, sku, enableVariants } of products.docs)
      if (sku && !enableVariants) found.push({ sku, product: id, option: null })
    const options = await payload.find({
      collection: "variants",
      select: { sku: true, product: true },
      ...asked,
    })
    for (const { id, sku, product } of options.docs) {
      // An option outlives a product that is deleted for good, and nobody can sell it or open its form.
      const of = numberOf(product)
      if (sku && of !== undefined) found.push({ sku, product: of, option: id })
    }
  }
  return found
}

/** What is saved: a product, or an option of one. A number that isn't there yet is undefined. */
export type Saved = Readonly<{ product: number | undefined; option?: number | undefined }>

/** A product and its options never get in each other's way: once it has options, it has no SKU of its own. */
const isItself = (saved: Saved, by: InUse) =>
  by.product === saved.product &&
  (!("option" in saved) || by.option === null || by.option === saved.option)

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

/** Why a product or an option can't have this SKU, or null while nothing else has it (CAT-52). */
export async function skuTaken(req: PayloadRequest, sku: string, saved: Saved) {
  await waitForNames(req)
  const other = (await inUse(req, { equals: sku })).find(
    (by) => by.sku === sku && !isItself(saved, by)
  )
  return other ? sayWho(req, other) : null
}

/** The next free SKU of a craft and an item type, by what each of them starts with (CAT-19). */
export async function nextFreeSku(req: PayloadRequest, start: string) {
  return nextSku(
    start,
    (await inUse(req, { like: start })).map(({ sku }) => sku)
  )
}
