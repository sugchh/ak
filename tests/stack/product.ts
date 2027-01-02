import type { Payload, RequiredDataFromCollectionSlug } from "payload"

import { photograph } from "./photograph.mjs"

type ProductData = RequiredDataFromCollectionSlug<"products">

/** How many SKUs this process has given out, so that no two things have the same. */
let given = 0
const nextSku = () => `STALL-TRY-${String((given += 1)).padStart(3, "0")}`

/**
 * Three capitals for the code of an item type, or for the end of a craft's word. No two of a store share one (CAT-52), so
 * a file that makes several counts them.
 */
export const lettersOf = (at: number) =>
  [at / 676, at / 26, at].map((each) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ".charAt(each % 26)).join("")

/**
 * A product as every test saves one, with all that a shopper has to see but for what it is chosen from
 * (`listsFor`), so that a field that each product must have is written here alone. `more` is what a case needs to
 * be otherwise.
 */
export const productCalled = (title: string, more: Partial<ProductData> = {}): ProductData => ({
  title,
  slug: title.toLowerCase().replaceAll(" ", "-"),
  _status: "published",
  inventory: 9,
  priceInINR: 100000,
  sku: nextSku(),
  district: "Birbhum",
  state: "in-wb",
  sizes: [{ measure: "length", centimetres: 30 }],
  included: [{ quantity: 1, item: "tray" }],
  stockNature: "small_batch",
  gstClass: "flat_18",
  hsCode: "4419",
  parcel: { grams: 450, length: 35, width: 25, height: 5 },
  ...more,
})

/** One option of a product, whole and published, by the values that name it, such as Small. */
export const optionOf = (
  product: number,
  options: number[],
  more: Partial<RequiredDataFromCollectionSlug<"variants">> = {}
): RequiredDataFromCollectionSlug<"variants"> => ({
  product,
  options,
  inventory: 9,
  priceInINR: 100000,
  sku: nextSku(),
  _status: "published",
  ...more,
})

/** A kind of choice that the options of a product differ in, such as Size, and the numbers of its values in their order. */
export async function kindOf(payload: Payload, label: string, ...values: string[]) {
  const context = { disableRevalidate: true }
  const data = { label, name: label.toLowerCase() }
  const { id } = await payload.create({ collection: "variantTypes", data, context })
  const made: number[] = []
  for (const value of values) {
    const choice = { label: value, value: value.toLowerCase(), variantType: id }
    made.push((await payload.create({ collection: "variantOptions", data: choice, context })).id)
  }
  return { id, values: made }
}

type Chosen = {
  craft: number
  itemType: number
  materials: number[]
  photographs: { image: number }[]
}

/** What a whole product is chosen from, made once in a store: a craft, an item type, a material and a photograph. */
export async function listsFor(payload: Payload): Promise<Chosen> {
  // No page of a store that is being filled is open, so there is none to draw again.
  const context = { disableRevalidate: true }
  const words = { place: "Birbhum, West Bengal", summary: "Trays, as the tests sell them." }
  const craft = await payload.create({
    collection: "crafts",
    data: {
      title: "Stall craft",
      slug: "stall-craft",
      skuWord: "STALL",
      thread: "running_stitch",
      _status: "published",
      ...words,
    },
    context,
  })
  const itemType = await payload.create({
    collection: "itemTypes",
    data: { title: "Tray", slug: "tray", plural: "trays", skuCode: "TRY" },
    context,
  })
  const material = await payload.create({
    collection: "materials",
    data: { title: "Wood" },
    context,
  })
  const data = await photograph(28)
  const file = { name: "tray.webp", data, mimetype: "image/webp", size: data.length }
  const image = await payload.create({
    collection: "media",
    data: { alt: "A tray, seen whole" },
    file,
    context,
  })
  return {
    craft: craft.id,
    itemType: itemType.id,
    materials: [material.id],
    photographs: [{ image: image.id }],
  }
}
