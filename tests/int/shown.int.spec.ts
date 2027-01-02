import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"
import { readFrame } from "@/lib/data/frame"
import { readProduct } from "@/lib/data/products"

import { photograph } from "../stack/photograph.mjs"
import { lettersOf, optionOf, productCalled } from "../stack/product"
import { call } from "./call"
import { openStore } from "./owner"

// Whether shoppers see a product, as a page, a link of the frame and Payload's own API each read it (CAT-7), and that
// none of them reads an older state (CAT-11): most of what decides it changes without a save of the product.

const preview = vi.hoisted(() => ({ isEnabled: false }))
vi.mock("next/headers", () => ({ draftMode: () => Promise.resolve(preview) }))
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

const context = { disableRevalidate: true }
let payload: Payload
let token: string
let made = 0

beforeAll(async () => {
  ;({ payload, token } = await openStore())
})

const fileOf = async (name: string) => {
  const data = await photograph(200)
  return { name, data, mimetype: "image/webp", size: data.length }
}

/** A whole product with a craft, a type, a material, a method and a photograph of its own. */
async function ownProduct(more: Parameters<typeof productCalled>[1] = {}) {
  made += 1
  const title = `Tray ${made}`
  const letters = lettersOf(made)
  const skus = `STALL${letters}-${letters}`
  const own = { title, slug: `tray-${made}` }
  const words = { place: "Birbhum, West Bengal", summary: "Trays." }
  const save = async (collection: "crafts" | "itemTypes", data: object) =>
    (await payload.create({ collection, data: { ...own, ...data } as never, context })).id
  const craft = await save("crafts", {
    skuWord: `STALL${letters}`,
    thread: "running_stitch",
    _status: "published",
    ...words,
  })
  const itemType = await save("itemTypes", { plural: "trays", skuCode: letters })
  const { id: material } = await payload.create({
    collection: "materials",
    data: { title: "Cotton", claims: ["cotton"] },
    context,
  })
  const { id: method } = await payload.create({
    collection: "makingMethods",
    data: { title: "Hand painted", claims: ["hand_painted"] },
    context,
  })
  const { id: image } = await payload.create({
    collection: "media",
    data: { alt: "A tray, seen whole" },
    file: await fileOf(`tray-${made}.webp`),
    context,
  })
  const product = await payload.create({
    collection: "products",
    data: productCalled(title, {
      craft,
      itemType,
      materials: [material],
      makingMethod: method,
      photographs: [{ image }],
      sku: `${skus}-001`,
      ...more,
    }),
    context,
  })
  const { id, slug } = product
  return { id, slug, skus, craft, itemType, material, method, image }
}
type Own = Awaited<ReturnType<typeof ownProduct>>

/** It, sold as the options Small and Large. */
async function ownWithOptions(more: Parameters<typeof productCalled>[1] = {}) {
  const size = await payload.create({
    collection: "variantTypes",
    data: { name: "size", label: "Size" },
    context,
  })
  const product = await ownProduct({ enableVariants: true, variantTypes: [size.id], ...more })
  const sell = async (label: string, number: string) => {
    const { id: value } = await payload.create({
      collection: "variantOptions",
      data: { label, value: label.toLowerCase(), variantType: size.id },
      context,
    })
    const sku = `${product.skus}-${number}`
    const data = optionOf(product.id, [value], { inventory: 1, sku })
    const { id } = await payload.create({ collection: "variants", data, context })
    return { id, value }
  }
  const small = await sell("Small", "002")
  return { ...product, kind: size.id, small, large: await sell("Large", "003") }
}

/** Whether a stranger finds it, by every way in: each has to say the same. */
async function isShown({ id, slug }: Pick<Own, "id" | "slug">): Promise<boolean> {
  const asked = `products?where[id][equals]=${id}`
  const answers = [
    (await call(GET, `products/${id}`)).status === 200,
    (await call(GET, asked)).body.docs.length === 1,
    (await call(GET, `${asked}&draft=true`)).body.docs.length === 1,
    (await call(GET, asked.replace("?", "/count?"))).body.totalDocs === 1,
    (await readProduct(slug)) !== null,
  ]
  const [first = false] = answers
  expect(answers, `${slug}, by each way in`).toEqual(answers.map(() => first))
  return first
}

type Changed =
  | "media"
  | "materials"
  | "makingMethods"
  | "variants"
  | "variantOptions"
  | "variantTypes"
  | "products"
const change = (collection: Changed) => (id: number, data: object) =>
  payload.update({ collection, id, data: data, context })
type Listed = "crafts" | "itemTypes" | "materials" | "media" | "variantOptions" | "variants"
const remove = (collection: Listed, id: number) => payload.delete({ collection, id, context })
/** Takes it out of the database itself, since Payload's own ways refuse that while a product has it (CAT-30). */
const lose = (collection: Listed, id: number) =>
  payload.db.deleteOne({ collection, where: { id: { equals: id } } })
/** As the shop plugin takes what an order bought out of the stock: under Payload's hooks, and its dates. */
const take = (collection: "products" | "variants", id: number, count: number) =>
  payload.db.updateOne({ collection, id, data: { inventory: { $inc: -count } } })

// CAT-7, CAT-8 and CAT-11
describe("a product that is whole", () => {
  it("is shown by every way in, and hidden by each once a price, a weight or a size is 0", async () => {
    const own = await ownProduct()
    expect(await isShown(own)).toBe(true)
    const parcel = { grams: 450, length: 35, width: 25, height: 5 }
    for (const [name, zero] of [
      ["the price", { priceInINR: 0 }],
      ["the weight", { parcel: { ...parcel, grams: 0 } }],
      ["a size of the parcel", { parcel: { ...parcel, width: 0 } }],
    ] as const) {
      await change("products")(own.id, zero)
      expect(await isShown(own), name).toBe(false)
      await change("products")(own.id, { priceInINR: 100000, parcel })
      expect(await isShown(own), `${name}, put right`).toBe(true)
    }
    await change("products")(own.id, { sizes: [{ measure: "length", centimetres: 0 }] })
    expect(await isShown(own), "a size of its own hides nothing").toBe(true)
  })

  // LST-42: the store has no broader lists for now.
  it("is shown by its craft and its item type, with no category to be asked for", async () => {
    const own = await ownProduct()
    expect(await isShown(own)).toBe(true)
    expect((await call(GET, `products/${own.id}`)).body).not.toHaveProperty("category")
    expect((await call(GET, "categories")).status).toBe(404)
  })

  it("is read by the store owner whatever it lacks", async () => {
    const own = await ownProduct({ hsCode: null })
    expect(await isShown(own)).toBe(false)
    expect((await call(GET, `products/${own.id}`, { token })).body).toMatchObject({ id: own.id })
  })

  it("is hidden by what changes without a save of it, at the very next read", async () => {
    const says = (description: string) => ({ description })
    const cases: [string, object, (own: Own) => Promise<unknown>][] = [
      ["the words of its photograph", {}, ({ image }) => change("media")(image, { alt: " " })],
      [
        "a claim in them",
        {},
        ({ image }) => change("media")(image, { alt: "An antique tray, seen whole" }),
      ],
      ["its photograph, deleted", {}, ({ image }) => remove("media", image)],
      ["its craft, deleted", {}, ({ craft }) => lose("crafts", craft)],
      ["its item type, deleted", {}, ({ itemType }) => lose("itemTypes", itemType)],
      ["its material, deleted", {}, ({ material }) => lose("materials", material)],
      [
        "what its material backs",
        says("A cotton tray."),
        ({ material }) => change("materials")(material, { title: "Textile", claims: [] }),
      ],
      [
        "what its making method backs",
        says("A hand-painted tray."),
        ({ method }) =>
          change("makingMethods")(method, { title: "Hand carved", claims: ["hand_carved"] }),
      ],
    ]
    for (const [name, more, happens] of cases) {
      const own = await ownProduct(more)
      expect(await isShown(own), `before ${name}`).toBe(true)
      await happens(own)
      expect(await isShown(own), name).toBe(false)
    }
  })

  // A craft saves itself as a draft while its words are written (CAT-61), and that says nothing to shoppers.
  it("is hidden while its craft is a draft, and not by a newer draft over a published one", async () => {
    const own = await ownProduct()
    const craft = { collection: "crafts", id: own.craft, context } as const
    await payload.update({ ...craft, data: { summary: "Words on the way" }, draft: true })
    expect(await isShown(own), "under a newer draft").toBe(true)
    await payload.update({ ...craft, data: { _status: "draft" } })
    expect(await isShown(own), "once the craft is taken out of the store").toBe(false)
    expect((await call(GET, `products/${own.id}/verdict`, { token })).body.needs).toMatchObject([
      { label: "Craft", says: `Tray ${made} isn’t published` },
    ])
    await payload.update({ ...craft, data: { _status: "published" } })
    expect(await isShown(own), "once it is published").toBe(true)
  })

  // An order takes stock off in the database itself, with no hook of Payload's and no new date on the product.
  it("is shown again once the last piece too many of one of a kind is sold", async () => {
    const own = await ownProduct({ stockNature: "one_of_a_kind", inventory: 2 })
    expect(await isShown(own)).toBe(false)
    await take("products", own.id, 1)
    expect(await isShown(own)).toBe(true)
  })
})

// CAT-9
it("a photograph without its words leaves the product on sale while another has them", async () => {
  const own = await ownProduct()
  const { id: image } = await payload.create({
    collection: "media",
    data: { alt: "The reverse" },
    file: await fileOf("reverse.webp"),
    context,
  })
  await change("products")(own.id, { photographs: [{ image: own.image }, { image }] })
  await change("media")(own.image, { alt: " " })
  expect(await isShown(own)).toBe(true)
  await remove("media", image)
  expect(await isShown(own)).toBe(false)
})

// CAT-58: the form of a photograph says that what shows it goes without it, and nobody has to take its place away.
it("a photograph that is deleted goes from its product, which is saved and brought back as before", async () => {
  const own = await ownProduct()
  const { id: image } = await payload.create({
    collection: "media",
    data: { alt: "The reverse" },
    file: await fileOf("gone.webp"),
    context,
  })
  await change("products")(own.id, { photographs: [{ image: own.image }, { image }] })
  await remove("media", image)
  const route = `products/${own.id}`
  const read = async () => (await call(GET, `${route}?depth=0`, { token })).body.photographs
  expect(await read()).toMatchObject([{ image: own.image }])
  const { body: told } = await call(GET, `${route}/verdict`, { token })
  expect(JSON.stringify(told)).not.toContain("Photograph 2")
  for (const [address, body] of [
    [`${route}/count`, { count: 3 }],
    [route, { title: "Tray with one view", _status: "published" }],
  ] as const)
    expect((await call(PATCH, address, { body, token })).status, address).toBe(200)

  // A version has it no more either.
  const versions = `products/versions?where[parent][equals]=${own.id}&limit=1&sort=-createdAt`
  const older = (await call(GET, `${versions}&page=2`, { token })).body.docs[0].id
  const back = await call(POST, `products/versions/${older}`, { body: {}, token })
  expect(back.status, JSON.stringify(back.body)).toBe(200)
  expect(await read()).toMatchObject([{ image: own.image }])
  await remove("media", own.image)
  const { body } = await call(GET, `${route}/verdict`, { token })
  expect(body.needs).toMatchObject([{ of: null, label: "Photographs", says: "missing" }])
})

describe("a product with options", () => {
  const isOptionShown = async (id: number) => (await call(GET, `variants/${id}`)).status === 200

  it("is hidden with its options by what happens to one of them, at the very next read", async () => {
    type Sold = Awaited<ReturnType<typeof ownWithOptions>>
    const cases: [string, (own: Sold) => Promise<unknown>][] = [
      ["a price of 0", ({ small }) => change("variants")(small.id, { priceInINR: 0 })],
      ["a lost SKU", ({ small }) => change("variants")(small.id, { sku: null })],
      // CAT-71: an option holds these itself, or leaves them to its product.
      ["a weight of 0", ({ small }) => change("variants")(small.id, { parcel: { grams: 0 } })],
      [
        "its product's weight, gone",
        ({ id }) => change("products")(id, { parcel: { grams: null } }),
      ],
      [
        "a claim in what it includes",
        ({ small }) =>
          change("variants")(small.id, { included: [{ quantity: 1, item: "silk tray" }] }),
      ],
      [
        "a claim in the name of its value",
        ({ small }) => change("variantOptions")(small.value, { label: "Pure silk" }),
      ],
      [
        "a claim in the name of the choice",
        ({ kind }) => change("variantTypes")(kind, { label: "Silk lining" }),
      ],
      ["its value, deleted", ({ small }) => remove("variantOptions", small.value)],
      [
        "both unpublished",
        async ({ small, large }) => {
          for (const { id } of [small, large]) await change("variants")(id, { _status: "draft" })
        },
      ],
      [
        "both in the trash",
        async ({ small, large }) => {
          const deletedAt = new Date().toISOString()
          for (const { id } of [small, large]) await change("variants")(id, { deletedAt })
        },
      ],
      [
        "both deleted",
        async ({ small, large }) => {
          for (const { id } of [small, large]) await remove("variants", id)
        },
      ],
    ]
    for (const [name, happens] of cases) {
      const own = await ownWithOptions()
      expect([await isShown(own), await isOptionShown(own.large.id)], `before ${name}`).toEqual([
        true,
        true,
      ])
      await happens(own)
      expect([await isShown(own), await isOptionShown(own.large.id)], name).toEqual([false, false])
    }
  })

  // CAT-70
  it("stays without a parcel of its own once each option has one", async () => {
    const own = await ownWithOptions()
    const parcel = { grams: 450, length: 35, width: 25, height: 5 }
    await change("variants")(own.small.id, { parcel })
    await change("products")(own.id, {
      parcel: { grams: null, length: null, width: null, height: null },
    })
    expect(await isShown(own), "while the other has none").toBe(false)
    await change("variants")(own.large.id, { parcel })
    expect(await isShown(own)).toBe(true)
  })

  it("stays while one option is left, and comes back with a second of one of a kind sold", async () => {
    const own = await ownWithOptions()
    await change("variants")(own.small.id, { _status: "draft", priceInINR: 0 })
    expect(await isShown(own)).toBe(true)
    await remove("variants", own.small.id)
    expect(await isShown(own)).toBe(true)
    await change("products")(own.id, { stockNature: "one_of_a_kind" })
    await change("variants")(own.large.id, { inventory: 2 })
    expect(await isShown(own)).toBe(false)
    await take("variants", own.large.id, 1)
    expect(await isShown(own)).toBe(true)
  })
})

it("the frame leads to a product only while shoppers see it", async () => {
  const own = await ownProduct()
  const url = `/products/${own.slug}`
  const links = [{ link: { type: "custom" as const, label: "It", url } }]
  await payload.updateGlobal({ slug: "header", data: { links }, context })
  const labels = async () => (await readFrame()).header.map(({ label }) => label)
  expect(await labels()).toEqual(["It"])
  await change("media")(own.image, { alt: " " })
  expect(await labels()).toEqual([])
})

// A change keeps its connection to the database until it ends, and nobody else sees it before that.
it("a change reads the products as it has left them, and nobody else does until it is saved", async () => {
  const own = await ownProduct()
  const transactionID = (await payload.db.beginTransaction())!
  const req = { transactionID, context }
  const asStranger = { collection: "products", overrideAccess: false } as const
  const where = { id: { equals: own.id } }
  await payload.update({ collection: "media", id: own.image, data: { alt: " " }, req })
  expect((await payload.find({ ...asStranger, where, req })).docs).toEqual([])
  expect(await isShown(own)).toBe(true)
  await payload.db.rollbackTransaction(transactionID)
  expect(await isShown(own)).toBe(true)
  expect((await payload.find({ ...asStranger, where })).docs).toHaveLength(1)
})

// Each part of a page asks by itself, and the first page after a change would read every product for each of them.
it("many who ask at one moment after a change all see it, and the products are read for them once", async () => {
  const own = await ownProduct()
  await change("media")(own.image, { alt: " " })
  const readings = vi.spyOn(payload.db, "beginTransaction")
  const ask = () => call(GET, `products/${own.id}`)
  const all = async (count: number) =>
    (await Promise.all(Array.from({ length: count }, ask))).map(({ status }) => status)
  try {
    expect(new Set(await all(40))).toEqual(new Set([404]))
    expect(readings).toHaveBeenCalledTimes(1)
    // And once more where nothing has changed since.
    expect(new Set(await all(5))).toEqual(new Set([404]))
    expect(readings).toHaveBeenCalledTimes(1)
  } finally {
    readings.mockRestore()
  }
})

it("nobody but the store owner changes what decides it", async () => {
  const own = await ownProduct()
  const body = { priceInINR: 0 }
  expect((await call(PATCH, `products/${own.id}`, { body })).status).toBe(403)
  expect(await isShown(own)).toBe(true)
})
