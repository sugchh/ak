import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { listsFor, optionOf, productCalled } from "../stack/product"
import { call } from "./call"

// What the store offers for a product before it is saved: the next SKU of its craft and its item type (CAT-19), and an
// address that nothing else has (CAT-24), as the form asks for them. And the address that a save without one gets.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

const context = { disableRevalidate: true }
let payload: Payload
let token: string
/** Kantha and a saree, which no other case of this file has products of. */
let kantha: { craft: number; itemType: number }

beforeAll(async () => {
  payload = await getPayload({ config })
  const owner = { email: "owner@artisankatha.test", password: "not-for-production" }
  await payload.create({ collection: "users", data: owner })
  token = (await call(POST, "users/login", { body: owner })).body.token
  await listsFor(payload)
  kantha = await chosenFrom("Kantha", "KANTHA", "Saree", "SAR")
})

async function chosenFrom(craft: string, skuWord: string, itemType: string, skuCode: string) {
  const words = { place: "Birbhum", summary: "A craft.", thread: "running_stitch" as const }
  const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-")
  const made = await payload.create({
    collection: "crafts",
    data: { title: craft, slug: slug(craft), skuWord, ...words },
    context,
  })
  const type = await payload.create({
    collection: "itemTypes",
    data: { title: itemType, slug: slug(itemType), plural: `${itemType}s`, skuCode },
    context,
  })
  return { craft: made.id, itemType: type.id }
}
type Asked = Record<string, string | number>
const offered = async (asked: Asked) => {
  const query = new URLSearchParams(Object.entries(asked).map(([name, of]) => [name, String(of)]))
  const { status, body } = await call(GET, `products/offer?${query.toString()}`, { token })
  expect(status, JSON.stringify(body)).toBe(200)
  return body as { start: string | null; sku: string | null; address: string | null }
}
const create = (title: string, more: object = {}) =>
  payload.create({ collection: "products", data: productCalled(title, more), context })

// CAT-19
describe("a SKU", () => {
  it("is offered as soon as the craft and the item type are chosen, one past the highest in use", async () => {
    expect(await offered({ craft: kantha.craft })).toMatchObject({ sku: null })
    expect(await offered(kantha)).toMatchObject({ sku: "KANTHA-SAR-001" })
    const { id } = await create("First saree", { ...kantha, sku: "KANTHA-SAR-007" })
    // A draft has its number too, and so has what lies in the trash.
    await payload.update({
      collection: "products",
      id,
      data: { sku: "KANTHA-SAR-008" },
      draft: true,
      context,
    })
    expect(await offered(kantha)).toMatchObject({ sku: "KANTHA-SAR-009" })
    const binned = await create("Binned saree", { ...kantha, sku: "KANTHA-SAR-009" })
    const deletedAt = new Date().toISOString()
    await payload.update({ collection: "products", id: binned.id, data: { deletedAt }, context })
    expect(await offered(kantha)).toMatchObject({ sku: "KANTHA-SAR-010" })
    await payload.delete({ collection: "products", id: binned.id, trash: true, context })
    expect(await offered(kantha)).toMatchObject({ sku: "KANTHA-SAR-009" })
  })

  it("waits for the word of a craft that is still being written, and takes its newest one", async () => {
    // The craft's own form, opened over the product's, saves itself after the first letters of its name.
    const form = (body: object) => ({ body: { ...body, _status: "draft" }, token })
    const { body } = await call(POST, "crafts?draft=true", form({ title: "Sab" }))
    const craft: number = body.doc.id
    const { itemType } = kantha
    expect(await offered({ craft, itemType })).toMatchObject({ start: null, sku: null })
    const words = { title: "Sabai weaving", skuWord: "SABAI" }
    await call(PATCH, `crafts/${craft}?draft=true`, form(words))
    const asked = { craft, itemType, title: "Grey owls" }
    expect(await offered(asked)).toMatchObject({ start: "SABAI-SAR", sku: "SABAI-SAR-001" })
    await create("Grey owls", { slug: "grey-owls", sku: null })
    expect(await offered(asked)).toMatchObject({ address: "grey-owls-sabai-weaving" })
    // The verdict asks for the craft to be published, and says nothing of a word that isn't there.
    const sku = "SABAI-SAR-001"
    const { id } = await create("Sabai saree", { craft, itemType, sku })
    const { body: told } = await call(GET, `products/${id}/verdict`, { token })
    const says = (label: string) =>
      told.needs.find((each: { label: string }) => each.label === label)?.says
    expect(says("Craft")).toMatch(/isn’t published$/)
    expect(says("SKU")).toBeUndefined()
  })

  it("is offered for an option by its product, past the numbers of the other options", async () => {
    const dokra = await chosenFrom("Dokra", "DOKRA", "Figure", "FIG")
    const colour = await payload.create({
      collection: "variantTypes",
      data: { name: "colour", label: "Colour" },
      context,
    })
    const red = await payload.create({
      collection: "variantOptions",
      data: { label: "Red", value: "red", variantType: colour.id },
      context,
    })
    const more = { ...dokra, enableVariants: true, variantTypes: [colour.id], sku: null }
    const { id: product } = await create("Owl in colours", more)
    expect(await offered({ product })).toMatchObject({ sku: "DOKRA-FIG-001" })
    const data = optionOf(product, [red.id], { sku: "DOKRA-FIG-001" })
    await payload.create({ collection: "variants", data, context })
    expect(await offered({ product })).toMatchObject({ sku: "DOKRA-FIG-002" })
  })

  it("is offered to nobody but whoever runs the store", async () => {
    expect((await call(GET, `products/offer?craft=${kantha.craft}`)).status).toBe(403)
  })
})

// CAT-24
describe("an address", () => {
  it("is made from the title, and takes the craft, the item type and the SKU's number while it is taken", async () => {
    const asked = { ...kantha, title: "Red birds", sku: "KANTHA-SAR-014" }
    expect(await offered(asked)).toMatchObject({ address: "red-birds" })
    const { id } = await create("Red birds", { slug: "red-birds", sku: null })
    expect(await offered(asked)).toMatchObject({ address: "red-birds-kantha" })
    // The product itself keeps the one that it has.
    expect(await offered({ ...asked, id })).toMatchObject({ address: "red-birds" })
    await create("Red birds", { slug: "red-birds-kantha", sku: null })
    expect(await offered(asked)).toMatchObject({ address: "red-birds-kantha-saree" })
    await create("Red birds", { slug: "red-birds-kantha-saree", sku: null })
    expect(await offered(asked)).toMatchObject({ address: "red-birds-kantha-saree-014" })
    expect(await offered({ ...asked, title: "কাঁথা শাড়ি" })).toMatchObject({
      address: "kantha-saree",
    })
  })

  // CAT-23
  it("is none that led to another product before, whose links lead there for good", async () => {
    const { id } = await create("Yellow birds", { slug: "yellow-birds", sku: null })
    await payload.update({ collection: "products", id, data: { slug: "golden-birds" }, context })
    expect(await offered({ title: "Yellow birds" })).toMatchObject({ address: "yellow-birds-2" })
    expect(await offered({ title: "Yellow birds", id })).toMatchObject({ address: "yellow-birds" })
  })

  it("is given to each product that is saved without one, whatever others are called", async () => {
    const made: string[] = []
    for (let at = 0; at < 3; at += 1)
      made.push((await create("Blue birds", { ...kantha, slug: "", sku: null })).slug)
    expect(made).toEqual(["blue-birds", "blue-birds-kantha", "blue-birds-kantha-saree"])
    // Two at one moment are two products all the same.
    const body = { title: "Green birds", ...kantha }
    const both = await Promise.all([1, 2].map(() => call(POST, "products", { body, token })))
    expect(both.map(({ status }) => status)).toEqual([201, 201])
    expect(both.map(({ body: { doc } }) => doc.slug).sort()).toEqual([
      "green-birds",
      "green-birds-kantha",
    ])
    const bengali = await create("কাঁথা শাড়ি", { slug: "", sku: null })
    expect(bengali.slug).toBe("piece")
  })

  it("is a copy's own too, and the copy has no SKU until it is given one", async () => {
    const { id } = await create("White birds", { ...kantha, sku: "KANTHA-SAR-040" })
    const { status, body } = await call(POST, `products/${id}/duplicate`, { body: {}, token })
    expect(status, JSON.stringify(body)).toBe(200)
    expect(body.doc).toMatchObject({ slug: "white-birds-kantha", sku: null, title: "White birds" })
  })

  it("that another product has is refused under its own field, and names that one", async () => {
    await create("Vase", { slug: "vase", sku: null })
    const body = { title: "Other vase", slug: "vase" }
    for (const route of ["products", "products?draft=true"]) {
      const { status, body: answer } = await call(POST, route, { body, token })
      expect(status, route).toBe(400)
      expect(answer.errors[0].data.errors).toMatchObject([
        { path: "slug", message: "“Vase” has this address already. Type another." },
      ])
    }
    // What was typed for a product stays its own, as the title changes.
    const { id } = await create("Jug", { slug: "jug", sku: null })
    const { body: saved } = await call(PATCH, `products/${id}`, { body: { title: "Jar" }, token })
    expect(saved.doc.slug).toBe("jug")
    // Once shoppers have had it, an emptied field is no wish for another (CAT-23).
    const { body: emptied } = await call(PATCH, `products/${id}`, { body: { slug: "" }, token })
    expect(emptied.doc.slug).toBe("jug")
  })
})
