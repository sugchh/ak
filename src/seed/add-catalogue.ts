import { readFile } from "node:fs/promises"
import path from "node:path"

import type { Payload } from "payload"

import {
  CATEGORIES,
  CRAFTS,
  ITEM_TYPES,
  MATERIALS,
  PRODUCTS,
  type SampleProduct,
} from "./catalogue"

const DAY = 24 * 60 * 60 * 1000

/**
 * Puts the sample catalogue into a store that holds none of it: the crafts, the item types, the categories and the
 * materials, and then the products with their photographs. It gives each product's number by its name in the address.
 */
export async function addCatalogue(payload: Payload): Promise<Map<string, number>> {
  // Nobody's page is open while a store is filled.
  const context = { disableRevalidate: true }
  /** The number of each document of a list, by its name. */
  const numbered = async <Kept extends { title: string }>(
    all: readonly Kept[],
    save: (data: Kept) => Promise<{ id: number }>
  ) => {
    const ids = new Map<string, number>()
    for (const data of all) ids.set(data.title, (await save(data)).id)
    return (title: string) => {
      const id = ids.get(title)
      if (id === undefined) throw new Error(`The sample catalogue has no "${title}"`)
      return id
    }
  }
  const craft = await numbered(CRAFTS, (data) =>
    payload.create({ collection: "crafts", data: { ...data, _status: "published" }, context })
  )
  const itemType = await numbered(ITEM_TYPES, (data) =>
    payload.create({ collection: "itemTypes", data, context })
  )
  const category = await numbered(CATEGORIES, (data) =>
    payload.create({ collection: "categories", data, context })
  )
  const material = await numbered(
    MATERIALS.map((title) => ({ title })),
    (data) => payload.create({ collection: "materials", data, context })
  )

  const addPhotograph = async ({ file: name, alt }: SampleProduct["photographs"][number]) => {
    const data = await readFile(path.join(import.meta.dirname, name))
    const file = { name: path.basename(name), data, mimetype: "image/webp", size: data.length }
    return (await payload.create({ collection: "media", data: { alt }, file, context })).id
  }
  const added = new Map<string, number>()
  for (const { arrivedDaysAgo, photographs, ...product } of PRODUCTS) {
    const shown = []
    for (const photograph of photographs)
      shown.push({ image: await addPhotograph(photograph), shows: photograph.shows ?? null })
    const { id, slug } = await payload.create({
      collection: "products",
      data: {
        ...product,
        craft: craft(product.craft),
        itemType: itemType(product.itemType),
        category: category(product.category),
        materials: product.materials.map(material),
        photographs: shown,
        arrivedOn: new Date(Date.now() - arrivedDaysAgo * DAY).toISOString(),
        _status: "published",
      },
      context,
    })
    added.set(slug, id)
  }
  return added
}
