import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { listsFor, optionOf, productCalled } from "../stack/product"
import { call } from "./call"

// What only one thing in the store can have: a SKU, a craft's word for them, an item type's code and an address
// (CAT-52). They are saved by Payload's own API, as the admin panel's forms do. offers.int.spec.ts has what a form offers
// before that.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let token: string
let lists: Awaited<ReturnType<typeof listsFor>>

beforeAll(async () => {
  payload = await getPayload({ config })
  const owner = { email: "owner@artisankatha.test", password: "not-for-production" }
  await payload.create({ collection: "users", data: owner })
  token = (await call(POST, "users/login", { body: owner })).body.token
  lists = await listsFor(payload)
})

type Body = Record<string, unknown>
async function save(handler: typeof POST, route: string, body: Body) {
  const { status, body: answer } = await call(handler, route, { body, token })
  expect(answer.errors, route).toBeUndefined()
  expect([200, 201]).toContain(status)
  return answer.doc as Body & { id: number; slug: string }
}
/** What the form says beside the fields that it refuses, by the field. */
async function refused(handler: typeof POST, route: string, body: Body) {
  const { status, body: answer } = await call(handler, route, { body, token })
  expect(status, JSON.stringify(answer)).toBe(400)
  const errors: { path: string; message: string }[] = answer.errors[0].data.errors
  return Object.fromEntries(errors.map(({ path, message }) => [path, message]))
}
const product = (title: string, more: Body = {}) =>
  save(POST, "products", productCalled(title, { ...lists, ...more }))

// CAT-52
describe("a SKU that is in use", () => {
  it("is refused under its own field, naming the product that has it", async () => {
    const { id } = await product("Tray with a SKU", { sku: "STALL-TRY-501" })
    const other = productCalled("Another tray", { sku: "STALL-TRY-501" })
    const says = "“Tray with a SKU” has this SKU already. Type another."
    expect(await refused(POST, "products", { ...other })).toEqual({ sku: says })
    // A draft would keep the number from both, and the store owner would learn of it at the worst moment.
    expect(await refused(POST, "products?draft=true", { ...other, _status: "draft" })).toEqual({
      sku: says,
    })
    // A space that came with a paste is no part of it.
    expect(await refused(POST, "products", { ...other, sku: " STALL-TRY-501 " })).toEqual({
      sku: says,
    })
    // The product itself keeps it, as often as it is saved.
    await save(PATCH, `products/${id}`, { sku: "STALL-TRY-501", title: "Tray with a SKU" })
  })

  it("is in use by an option too, and by a product in the trash, which can come back", async () => {
    const colour = await save(POST, "variantTypes", { name: "colour", label: "Colour" })
    const value = { label: "Red", value: "red", variantType: colour.id }
    const red = (await save(POST, "variantOptions", value)).id
    const { id } = await product("Tray in colours", {
      enableVariants: true,
      variantTypes: [colour.id],
      // What a product with options holds of its own means nothing, and no form shows it.
      sku: "STALL-TRY-510",
    })
    const option = optionOf(id, [red], { sku: "STALL-TRY-511" })
    const { id: variant } = await save(POST, "variants", { ...option })
    await save(PATCH, `variants/${variant}`, { sku: "STALL-TRY-511", inventory: 3 })
    const taking = (sku: string) => ({ ...productCalled("Taker", { sku }) })
    expect(await refused(POST, "products", taking("STALL-TRY-511"))).toEqual({
      sku: "“Tray in colours” has this SKU already, for its option Red. Type another.",
    })
    const plain = await save(POST, "products", taking("STALL-TRY-510"))
    // Nor does it stand in the way of the product with options, in whose form nobody could change it.
    for (const route of [`products/${id}`, `products/${id}?draft=true`])
      await save(PATCH, route, { sku: "STALL-TRY-510", enableVariants: true })
    expect(await refused(PATCH, `variants/${variant}`, { sku: "STALL-TRY-510" })).toEqual({
      sku: "“Taker” has this SKU already. Type another.",
    })

    await save(PATCH, `products/${plain.id}`, { deletedAt: new Date().toISOString() })
    const again = { ...productCalled("Taker again", { sku: "STALL-TRY-510" }) }
    expect(await refused(POST, "products", again)).toEqual({
      sku: "“Taker”, which is in the trash, has this SKU already. Type another.",
    })
  })

  it("is free again once its product is deleted for good, with the options that it had", async () => {
    const size = await save(POST, "variantTypes", { name: "size", label: "Size" })
    const value = { label: "Small", value: "small", variantType: size.id }
    const small = (await save(POST, "variantOptions", value)).id
    const more = { enableVariants: true, variantTypes: [size.id], sku: null }
    const { id } = await product("Tray in sizes", more)
    await save(POST, "variants", { ...optionOf(id, [small], { sku: "STALL-TRY-541" }) })
    await payload.delete({ collection: "products", id, context: { disableRevalidate: true } })
    const after = await product("Tray after it", { sku: "STALL-TRY-542" })
    await save(PATCH, `products/${after.id}`, { sku: "STALL-TRY-541" })
  })

  it("is in use as it was published, and as a newer draft has it", async () => {
    const { id } = await product("Tray with a newer draft", { sku: "STALL-TRY-520" })
    await save(PATCH, `products/${id}?draft=true`, { sku: "STALL-TRY-521" })
    for (const sku of ["STALL-TRY-520", "STALL-TRY-521"])
      expect(await refused(POST, "products", { ...productCalled("Third taker", { sku }) })).toEqual(
        {
          sku: "“Tray with a newer draft” has this SKU already. Type another.",
        }
      )
  })

  it("is given to one of many that ask for it at one moment", async () => {
    const asked = Array.from({ length: 6 }, (_, at) => {
      const body = { ...productCalled(`Tray ${at} of six`, { sku: "STALL-TRY-530" }) }
      return call(POST, "products", { body, token })
    })
    const statuses = (await Promise.all(asked)).map(({ status }) => status)
    expect(statuses.sort()).toEqual([201, 400, 400, 400, 400, 400])
  })
})

// CAT-52
describe("what two documents of a list may not share", () => {
  const CRAFT = { place: "Bankura", summary: "A craft.", thread: "running_stitch" }
  const lists: Record<string, [Body, Body, Record<string, string>]> = {
    "two crafts, a word for SKUs": [
      { title: "Dokra", slug: "dokra", skuWord: "DOKRA", ...CRAFT },
      { title: "Dhokra", slug: "dhokra", skuWord: "dokra", ...CRAFT },
      { skuWord: "“Dokra” has this word already. Type another." },
    ],
    "two crafts, an address": [
      { title: "Chhau", slug: "chhau", skuWord: "CHHAU", ...CRAFT },
      { title: "Chhau mask making", slug: "Chhau", skuWord: "MASK", ...CRAFT },
      { slug: "“Chhau” has this address already. Type another." },
    ],
    "two item types, a code": [
      { title: "Fan", slug: "fan", plural: "fans", skuCode: "FAN" },
      { title: "Fandangle", slug: "fandangle", plural: "fandangles", skuCode: "fan" },
      { skuCode: "“Fan” has this code already. Type another." },
    ],
    "two item types, an address": [
      { title: "Bag", slug: "bag", plural: "bags", skuCode: "BAG" },
      { title: "Bags", slug: "bag", plural: "bags", skuCode: "SAC" },
      { slug: "“Bag” has this address already. Type another." },
    ],
    "two categories, an address": [
      { title: "Art", slug: "art" },
      { title: "Arts", slug: "art" },
      { slug: "“Art” has this address already. Type another." },
    ],
  }
  const listOf = (title: string) =>
    title.startsWith("two crafts") ? "crafts" : title.includes("types") ? "itemTypes" : "categories"

  it("a craft's word, which a draft without a name has already", async () => {
    await save(POST, "crafts?draft=true", { skuWord: "SABAI", _status: "draft" })
    const sabai = { title: "Sabai", slug: "sabai", skuWord: "SABAI", ...CRAFT }
    expect(await refused(POST, "crafts", { ...sabai, _status: "published" })).toEqual({
      skuWord: "“Untitled” has this word already. Type another.",
    })
  })

  it.each(Object.entries(lists))("%s", async (name, [first, second, says]) => {
    const { id } = await save(POST, listOf(name), first)
    expect(await refused(POST, listOf(name), second)).toEqual(says)
    // Its own are its own.
    await save(PATCH, `${listOf(name)}/${id}`, first)
  })
})
