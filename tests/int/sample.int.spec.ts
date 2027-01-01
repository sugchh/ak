import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { beforeAll, expect, it, vi } from "vitest"

import { factsOf, offerOf } from "@/lib/product"
import { readProduct } from "@/lib/data/products"
import { addCatalogue } from "@/seed/add-catalogue"
import { CRAFTS, ITEM_TYPES, PRODUCTS } from "@/seed/catalogue"

// The sample data that ticket #20's button and the browser tests fill a store with, and a product's page as it reads
// its product from a store.

const preview = vi.hoisted(() => ({ isEnabled: false }))
/** The browser's session, if somebody has signed in. */
const session = vi.hoisted(() => new Headers())
vi.mock("next/headers", () => ({
  draftMode: () => Promise.resolve(preview),
  headers: () => Promise.resolve(session),
}))

const context = { disableRevalidate: true }
let payload: Payload
let added: Map<string, number>

beforeAll(async () => {
  payload = await getPayload({ config })
  added = await addCatalogue(payload)
})

it("the sample diary is for sale, with its craft, its item type, its category and its photographs in order", async () => {
  const diary = (await readProduct("sky-blue-floral-diary"))!
  expect(diary.id).toBe(added.get("sky-blue-floral-diary"))
  expect(diary).toMatchObject({
    title: "Sky Blue Floral Diary",
    craft: { title: "Kantha" },
    itemType: { title: "Diary" },
    category: { title: "Home and living", slug: "home-and-living" },
  })
  expect(offerOf(diary)).toEqual({ price: 75000, left: 3, sku: "KANTHA-DIA-001" })
  expect(factsOf(diary)[0]).toEqual({ term: "Material", words: "Textile and paper" })
  const images = (diary.photographs ?? []).map(({ image }) => image)
  expect(images).toMatchObject([
    { width: 1254, alt: expect.stringContaining("standing closed") },
    { width: 1254, alt: expect.stringContaining("from the back") },
    { width: 1448, alt: expect.stringContaining("open, showing") },
  ])
})

// CAT-43: a batch is recent on the day that a store is filled.
it("it arrived days before the store was filled, and not on a day that grows old", async () => {
  const { arrivedOn } = (await readProduct("sky-blue-floral-diary"))!
  const days = (Date.now() - Date.parse(arrivedOn!)) / (24 * 60 * 60 * 1000)
  expect(days).toBeGreaterThan(2.9)
  expect(days).toBeLessThan(3.2)
})

// CAT-40
it("the sample data holds nothing of the old catalogue that isn't for shoppers or for selling", () => {
  const all = JSON.stringify([CRAFTS, ITEM_TYPES, PRODUCTS])
  expect(all).not.toMatch(/AK-PHOTO|confidence|confirm|source_png|original|supplier|sha256/i)
  for (const { sku, title } of PRODUCTS) expect(sku, title).toMatch(/^[A-Z]{3,10}-[A-Z]{3}-\d{3}$/)
})

it("a product's page reads no draft, but for the admin panel's preview, which reads the newest", async () => {
  const id = added.get("sky-blue-floral-diary")!
  const draft = { title: "A draft of the diary", priceInINR: 99900 }
  await payload.update({ collection: "products", id, data: draft, draft: true, context })
  const data = { title: "Unseen", slug: "unseen", _status: "draft" as const }
  await payload.create({ collection: "products", data, context })
  expect(await readProduct("unseen")).toBeNull()
  expect(await readProduct("sky-blue-floral-diary")).toMatchObject({
    title: "Sky Blue Floral Diary",
    priceInINR: 75000,
  })

  preview.isEnabled = true
  try {
    // The browser keeps the preview's cookie after the store owner has signed out, and then for a shopper too.
    expect(await readProduct("unseen"), "signed out").toBeNull()
    const password = "not-for-production"
    for (const [email, isShown] of [
      ["asha@artisankatha.test", true],
      ["shopper@artisankatha.test", false],
    ] as const) {
      // The first user of a store is its admin.
      await payload.create({ collection: "users", data: { email, password } })
      const { token } = await payload.login({ collection: "users", data: { email, password } })
      session.set("authorization", `JWT ${token}`)
      expect((await readProduct("unseen")) !== null, email).toBe(isShown)
      if (!isShown) session.delete("authorization")
      else expect(await readProduct("sky-blue-floral-diary")).toMatchObject(draft)
    }
    const owner = { email: "asha@artisankatha.test", password }
    const { token } = await payload.login({ collection: "users", data: owner })
    session.set("authorization", `JWT ${token}`)
    expect(await readProduct("unseen")).toMatchObject(data)
    expect(await readProduct("sky-blue-floral-diary")).toMatchObject(draft)
  } finally {
    preview.isEnabled = false
  }
  await payload.update({ collection: "products", id, data: { _status: "draft" }, context })
  expect(await readProduct("sky-blue-floral-diary"), "once it is unpublished").toBeNull()
})
