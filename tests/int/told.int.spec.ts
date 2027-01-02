import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"
import type { Named, ToldOfProduct } from "@/lib/told"

import { listsFor, optionOf, productCalled } from "../stack/product"
import { call } from "./call"
import { openStore } from "./owner"

// What the admin panel tells the store owner of a product: the message of each save, and what the form's panel asks
// for (CAT-10 to CAT-12 and CAT-14), by the requests that the panel sends.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

const context = { disableRevalidate: true }
let payload: Payload
let token: string
let lists: Awaited<ReturnType<typeof listsFor>>
let photographs: { image: number }[]

beforeAll(async () => {
  ;({ payload, token } = await openStore())
  lists = await listsFor(payload)
  photographs = lists.photographs
})

const save = async (handler: typeof POST, route: string, body: object) => {
  const { status, body: answer } = await call(handler, route, { body, token })
  expect(answer.errors, route).toBeUndefined()
  expect([200, 201]).toContain(status)
  return answer as { doc: { id: number }; message: string }
}
const create = (title: string, more: object = {}) =>
  save(POST, "products", productCalled(title, { ...lists, ...more }))
const ask = async (id: number): Promise<ToldOfProduct> =>
  (await call(GET, `products/${id}/verdict`, { token })).body
/** A reason as the panel shows it: where it is, what it is of, its label, and what is wrong. */
const shown = ({ where, of, label, says }: Named) => [where, of, label, says]

// CAT-10
describe("the message of a save", () => {
  it("is that the product is on sale, or that shoppers can't see it and why", async () => {
    const { doc, message } = await create("Tray for sale")
    expect(message).toBe("Saved. This product is on sale")
    const route = `products/${doc.id}`
    expect((await save(PATCH, route, { priceInINR: 0, hsCode: "" })).message).toBe(
      "Saved, but shoppers can’t see this product: “Price, ₹”: 0, which counts as missing; “HS code”: missing"
    )
    const mended = { priceInINR: 50000, hsCode: "4419", inventory: 0 }
    expect((await save(PATCH, route, mended)).message).toBe(
      "Saved. Shoppers can see this product, and it has sold out"
    )
    const asDraft = `${route}?draft=true`
    expect((await save(PATCH, asDraft, { title: "Another" })).message).toBe(
      "Saved as a draft. Shoppers see the product as it was published, until you publish this"
    )
    // Publish would refuse this one, and shoppers go on seeing what was published.
    expect((await save(PATCH, asDraft, { priceInINR: -100 })).message).toBe(
      "Saved as a draft. Shoppers see the product as it was published, until you publish this. It still needs: “Price, ₹”: An amount can’t be less than ₹0."
    )
  })

  // CAT-10: a draft over a hidden product says why shoppers wouldn't see it once it is published either.
  it("names what a draft still needs, where the product is hidden for that already", async () => {
    const { doc } = await create("Tray without a code", { hsCode: null })
    const asDraft = `products/${doc.id}?draft=true`
    expect((await save(PATCH, asDraft, { subtitle: "For two cups" })).message).toBe(
      "Saved as a draft. Shoppers can’t see this product. Before it can go on sale, it needs: “HS code”: missing"
    )
    expect((await save(PATCH, asDraft, { hsCode: "4419" })).message).toBe(
      "Saved as a draft. Shoppers can’t see this product until you publish it"
    )
  })

  it("is the product's own after an option of it is saved too, and names the option", async () => {
    const size = await save(POST, "variantTypes", { name: "size", label: "Size" })
    const value = { label: "Small", value: "small", variantType: size.doc.id }
    const small = (await save(POST, "variantOptions", value)).doc.id
    const product = await create("Tray in sizes", {
      enableVariants: true,
      variantTypes: [size.doc.id],
    })
    expect(product.message).toBe("Saved, but shoppers can’t see this product: “Options”: missing")
    const option = await save(POST, "variants", optionOf(product.doc.id, [small]))
    expect(option.message).toBe("Saved. This product is on sale")
    const route = `variants/${option.doc.id}`
    expect((await save(PATCH, route, { priceInINR: 0 })).message).toBe(
      "Saved, but shoppers can’t see this product: Option Small, “Price, ₹”: 0, which counts as missing"
    )
    expect((await save(PATCH, `${route}?draft=true`, { priceInINR: 50000 })).message).toBe(
      "Saved as a draft. Shoppers don’t see this option until you publish it"
    )
    expect((await save(PATCH, `${route}?draft=true`, { priceInINR: 1000.5 })).message).toBe(
      "Saved as a draft. Shoppers don’t see this option until you publish it. It still needs: “Price, ₹”: An amount has two decimals at most, such as 1,499.50."
    )
  })

  // CAT-71 and CAT-12
  it("names the option that lacks what its product hasn't either, by the labels of the option's form", async () => {
    const size = await save(POST, "variantTypes", { name: "size", label: "Size" })
    const value = { label: "Large", value: "large", variantType: size.doc.id }
    const large = (await save(POST, "variantOptions", value)).doc.id
    const product = await create("Tray without a weight", {
      ...{ enableVariants: true, variantTypes: [size.doc.id] },
      ...{ parcel: { grams: 0, length: 35, width: 25, height: 5 }, included: [] },
    })
    const option = await save(POST, "variants", optionOf(product.doc.id, [large]))
    expect(option.message).toBe(
      "Saved, but shoppers can’t see this product: Option Large, “What's included”: missing, and the product has none either; Option Large, “Weight in grams”: missing, and the product has none either"
    )
    const own = { parcel: { grams: 620 }, included: [{ quantity: 1, item: "tray" }] }
    expect((await save(PATCH, `variants/${option.doc.id}`, own)).message).toBe(
      "Saved. This product is on sale"
    )
  })

  it("is Payload's own for anything else, and for a save that is refused", async () => {
    expect((await save(POST, "materials", { title: "Clay" })).message).toBe(
      "Material successfully created."
    )
    const { doc } = await create("Tray to refuse")
    const body = { priceInINR: -100 }
    const refused = await call(PATCH, `products/${doc.id}`, { body, token })
    expect(refused.status).toBe(400)
    expect(refused.body.errors[0].data.errors).toMatchObject([{ path: "priceInINR" }])
  })
})

// CAT-12
describe("the form's panel", () => {
  it("names each field by the label of its form, and where it stands", async () => {
    const { doc } = await save(POST, "products", { title: "A bowl", _status: "published" })
    const { isShown, needs, notes } = await ask(doc.id)
    expect(isShown).toBe(false)
    expect(needs.map(({ label }) => label)).toEqual([
      "Photographs",
      "District",
      "State",
      "Materials",
      "What's included",
      "Stock nature",
      "Price, ₹",
      "SKU",
      "GST class",
      "HS code",
      "Weight in grams",
      "Length in cm",
      "Width in cm",
      "Height in cm",
      "Craft",
      "Item type",
    ])
    expect(needs.map(shown)).toEqual(
      expect.arrayContaining([
        ["Words and photographs", null, "Photographs", "missing"],
        ["Price, stock and parcel › Parcel", null, "Weight in grams", "missing"],
        ["", null, "Craft", "missing"],
      ])
    )
    expect(needs[0]?.at).toEqual({ list: "products", id: doc.id, path: "photographs" })
    expect(notes.map(shown)).toContainEqual(["Facts", null, "Sizes", "missing"])
  })

  it("names a photograph by its number and its file, and leads to its own form", async () => {
    const [{ image }] = photographs as [{ image: number }]
    const { doc } = await create("Tray without words")
    await payload.update({ collection: "media", id: image, data: { alt: " " }, context })
    const { needs } = await ask(doc.id)
    expect(needs).toEqual([
      {
        of: "Photograph 1 (tray.webp)",
        label: "Alt text",
        where: "The photograph’s own form",
        at: { list: "media", id: image, path: "alt" },
        says: "missing, and no photograph has its words",
      },
    ])
    await payload.update({ collection: "media", id: image, data: { alt: "A tray" }, context })
    expect((await ask(doc.id)).needs).toEqual([])
  })

  it("asks of the newest draft what it lacks, and says what shoppers see of the one before it", async () => {
    const { doc } = await create("Tray with a draft")
    await save(PATCH, `products/${doc.id}?draft=true&autosave=true`, { hsCode: "" })
    expect(await ask(doc.id)).toMatchObject({
      isShown: true,
      heading: "This product is on sale",
      needs: [{ label: "HS code", says: "missing" }],
    })
    const first = await save(POST, "products?draft=true", { title: "A first draft" })
    const told = await ask(first.doc.id)
    expect([told.isShown, told.more]).toEqual([
      false,
      "It’s a draft. Before it can go on sale, it needs:",
    ])
    await payload.update({
      collection: "products",
      id: doc.id,
      data: { deletedAt: new Date().toISOString() },
      context,
    })
    expect(await ask(doc.id)).toMatchObject({ isShown: false, more: "It’s in the trash." })
  })

  // CAT-71: what stands in the product's own form, as its newest draft has it.
  it("is told what the product has for an option that leaves a field to it", async () => {
    const { doc } = await create("Tray to take from", { notIncluded: [] })
    const left = {
      ...{ sizes: "Length 30 cm", included: "One tray.", notIncluded: null },
      ...{ "parcel.grams": "450 g", "parcel.length": "35 cm" },
      ...{ "parcel.width": "25 cm", "parcel.height": "5 cm" },
    }
    expect((await ask(doc.id)).left).toEqual(left)
    await save(PATCH, `products/${doc.id}?draft=true`, { parcel: { grams: 500, width: null } })
    expect((await ask(doc.id)).left).toEqual({
      ...left,
      ...{ "parcel.grams": "500 g", "parcel.width": null },
    })
  })

  // CAT-19, CAT-32, CAT-51 and CAT-53: a draft is saved with whatever it holds, and publishing it is refused then.
  it("names each thing that Publish would refuse in a draft, and never promises that one is on sale", async () => {
    const draft = (title: string, more: object) =>
      save(POST, "products?draft=true", {
        ...productCalled(title, { ...lists, ...more }),
        _status: "draft",
      })
    const wrong = await draft("Tray at a loss", { priceInINR: -50000, sku: "abc" })
    expect((await ask(wrong.doc.id)).needs.map(shown)).toEqual([
      ["Price, stock and parcel", null, "Price, ₹", "An amount can’t be less than ₹0."],
      ["", null, "SKU", "“abc” isn’t of the shape of KANTHA-SAR-001"],
    ])
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    const long = await draft(`Tray ${"and tray ".repeat(30)}`.trim(), {
      slug: "a-long-tray",
      arrivedOn: nextWeek,
      sizes: [{ centimetres: 30 }],
    })
    const told = await ask(long.doc.id)
    expect(told.more).toBe("It’s a draft. Before it can go on sale, it needs:")
    expect(told.needs.map(shown)).toEqual([
      ["", null, "Title", "This value must be shorter than the max length of 120 characters."],
      ["Facts", "Size 1", "Measure", "This field is required."],
      [
        "Price, stock and parcel",
        null,
        "Arrived on",
        "This day hasn’t come yet. Choose today or a day before it.",
      ],
    ])
    const publish = await call(PATCH, `products/${long.doc.id}`, {
      body: { _status: "published" },
      token,
    })
    expect(
      publish.body.errors[0].data.errors.map(({ path }: { path: string }) => path).sort()
    ).toEqual(told.needs.map(({ at }) => at.path).sort())
  })

  it("answers nobody but the store owner, and for no product that isn't there", async () => {
    const { doc } = await create("Tray of ours")
    expect((await call(GET, `products/${doc.id}/verdict`)).status).toBe(403)
    for (const id of ["999999", "none"])
      expect((await call(GET, `products/${id}/verdict`, { token })).status, id).toBe(404)
  })
})
