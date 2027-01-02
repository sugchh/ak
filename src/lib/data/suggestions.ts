import type { PayloadRequest } from "payload"

import { addressesFor } from "@/lib/product-address"
import { skuStart } from "@/lib/sku"

import { nextFreeSku } from "./skus"
import { whyTaken } from "./taken"

/** What a product's form holds of it so far, saved or not. */
export type InForm = Readonly<{
  /** Its number, once it has one. */
  id: number | undefined
  title: string
  craft: number | undefined
  itemType: number | undefined
  sku: string | null
}>

/** What the store suggests in the place of what somebody has yet to type: null where too little is known. */
export type Suggestion = Readonly<{
  start: string | null
  sku: string | null
  address: string | null
}>

/** A craft or an item type as its own form has it, which may be a draft that is newer than what shoppers see; or null. */
const chosen = <List extends "crafts" | "itemTypes">(
  req: PayloadRequest,
  collection: List,
  id: number | undefined
) =>
  id === undefined
    ? null
    : req.payload.findByID({ collection, id, depth: 0, disableErrors: true, draft: true, req })

const listsOf = async (req: PayloadRequest, { craft, itemType }: InForm) => ({
  craft: await chosen(req, "crafts", craft),
  itemType: await chosen(req, "itemTypes", itemType),
})
type Lists = Awaited<ReturnType<typeof listsOf>>

async function freeAddress(
  req: PayloadRequest,
  { id, title, sku }: InForm,
  { craft, itemType }: Lists
) {
  const about = { title, sku, craft: craft?.title ?? null, itemType: itemType?.title ?? null }
  const asked = { list: "products", id, field: "slug", what: "address" }
  for (const value of addressesFor(about))
    if ((await whyTaken(req, { ...asked, value })) === null) return value
  return null
}

/** An address for a product that is saved without one. Nothing else has it, nor takes it before the save is done. */
export const addressFor = async (req: PayloadRequest, known: InForm) =>
  freeAddress(req, known, await listsOf(req, known))

/** The next SKU of its craft and its item type, and an address that nothing else has (CAT-19 and CAT-24). */
export async function suggestionFor(req: PayloadRequest, known: InForm): Promise<Suggestion> {
  const lists = await listsOf(req, known)
  const start = skuStart(lists.craft, lists.itemType)
  const sku = start === null ? null : await nextFreeSku(req, start)
  const address = await freeAddress(req, { ...known, sku: known.sku || sku }, lists)
  return { start, sku, address }
}
