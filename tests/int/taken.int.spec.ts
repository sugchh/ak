import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { listsFor, optionOf, productCalled } from "../stack/product"
import { call } from "./call"
import { openStore, type Store } from "./owner"

// What only one thing in the store can have: a SKU, a craft's word for them, an item type's code and an address
// (CAT-52). They are saved by Payload's own API, as the admin panel's forms do. offers.int.spec.ts has what a form offers
// before that.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let token: string
let save: Store["save"]
let wrong: Store["wrong"]
let lists: Awaited<ReturnType<typeof listsFor>>

beforeAll(async () => {
  ;({ payload, token, save, wrong } = await openStore())
  lists = await listsFor(payload)
})

type Body = Record<string, unknown>
const product = (title: string, more: Body = {}) =>
  save("products", productCalled(title, { ...lists, ...more }))

// CAT-52
describe("a SKU that is in use", () => {
  it("is refused under its own field, naming the product that has it", async () => {
    const { id } = await product("Tray with a SKU", { sku: "STALL-TRY-501" })
    const other = productCalled("Another tray", { sku: "STALL-TRY-501" })
    const says = "“Tray with a SKU” has this SKU already. Type another."
    expect(await wrong(POST, "products", { ...other })).toEqual({ sku: says })
    // A draft would keep the number from both, and the store owner would learn of it at the worst moment.
    expect(await wrong(POST, "products?draft=true", { ...other, _status: "draft" })).toEqual({
      sku: says,
    })
    // A space that came with a paste is no part of it.
    expect(await wrong(POST, "products", { ...other, sku: " STALL-TRY-501 " })).toEqual({
      sku: says,
    })
    // The product itself keeps it, as often as it is saved.
    await save(`products/${id}`, { sku: "STALL-TRY-501", title: "Tray with a SKU" })
  })

  it("is in use by an option too, and by a product in the trash, which can come back", async () => {
    const size = await save("variantTypes", { name: "size", label: "Size" })
    const value = { label: "Small", value: "small", variantType: size.id }
    const small = (await save("variantOptions", value)).id
    const { id } = await product("Tray in two sizes", {
      enableVariants: true,
      variantTypes: [size.id],
      // What a product with options holds of its own means nothing, and no form shows it.
      sku: "STALL-TRY-510",
    })
    const option = optionOf(id, [small], { sku: "STALL-TRY-511" })
    const { id: variant } = await save("variants", { ...option })
    await save(`variants/${variant}`, { sku: "STALL-TRY-511", inventory: 3 })
    const taking = (sku: string) => ({ ...productCalled("Taker", { sku }) })
    expect(await wrong(POST, "products", taking("STALL-TRY-511"))).toEqual({
      sku: "“Tray in two sizes” has this SKU already, for its option Small. Type another.",
    })
    const plain = await save("products", taking("STALL-TRY-510"))
    // Nor does it stand in the way of the product with options, in whose form nobody could change it.
    for (const route of [`products/${id}`, `products/${id}?draft=true`])
      await save(route, { sku: "STALL-TRY-510", enableVariants: true })
    expect(await wrong(PATCH, `variants/${variant}`, { sku: "STALL-TRY-510" })).toEqual({
      sku: "“Taker” has this SKU already. Type another.",
    })

    await save(`products/${plain.id}`, { deletedAt: new Date().toISOString() })
    const again = { ...productCalled("Taker again", { sku: "STALL-TRY-510" }) }
    expect(await wrong(POST, "products", again)).toEqual({
      sku: "“Taker”, which is in the trash, has this SKU already. Type another.",
    })
  })

  it("is free again once its product is deleted for good, with the options that it had", async () => {
    const size = await save("variantTypes", { name: "size", label: "Size" })
    const value = { label: "Small", value: "small", variantType: size.id }
    const small = (await save("variantOptions", value)).id
    const more = { enableVariants: true, variantTypes: [size.id], sku: null }
    const { id } = await product("Tray in sizes", more)
    await save("variants", { ...optionOf(id, [small], { sku: "STALL-TRY-541" }) })
    await payload.delete({ collection: "products", id, context: { disableRevalidate: true } })
    const after = await product("Tray after it", { sku: "STALL-TRY-542" })
    await save(`products/${after.id}`, { sku: "STALL-TRY-541" })
  })

  it("is in use as it was published, and as a newer draft has it", async () => {
    const { id } = await product("Tray with a newer draft", { sku: "STALL-TRY-520" })
    await save(`products/${id}?draft=true`, { sku: "STALL-TRY-521" })
    for (const sku of ["STALL-TRY-520", "STALL-TRY-521"])
      expect(await wrong(POST, "products", { ...productCalled("Third taker", { sku }) })).toEqual({
        sku: "“Tray with a newer draft” has this SKU already. Type another.",
      })
  })

  it("is free again once the only draft that had it has another", async () => {
    const draft = { ...productCalled("Tray in the making", { sku: "STALL-TRY-560" }) }
    const route = "products?draft=true"
    const { id } = await save(route, { ...draft, _status: "draft" })
    const given = { sku: "STALL-TRY-561", slug: "tray-of-another-name" }
    await save(`products/${id}?draft=true`, given)
    // Nobody published the first ones, and the form of that product doesn't show them.
    await product("Tray in the making", { sku: "STALL-TRY-560" })
    const taker = { ...productCalled("Later taker", given) }
    expect(await wrong(POST, "products", taker)).toEqual({
      sku: "“Tray in the making” has this SKU already. Type another.",
      slug: "“Tray in the making” has this address already. Type another.",
    })
  })

  // A product that somebody brings back to an older version asks for what it had then.
  it("stays with the product that is published with it, and a version that had it isn't brought back as a draft", async () => {
    const moved = await product("Tray that moved", { sku: "STALL-TRY-570" })
    await save(`products/${moved.id}`, { sku: "STALL-TRY-571" })
    const now = await product("Tray of today", { sku: "STALL-TRY-570" })
    const { body } = await call(
      GET,
      `products/versions?where[parent][equals]=${moved.id}&sort=createdAt&limit=1`,
      { token }
    )
    const first = `products/versions/${body.docs[0].id}`
    for (const route of [`${first}?draft=true`, first])
      expect(await wrong(POST, route, {}), route).toEqual({
        sku: "“Tray of today” has this SKU already. Type another.",
      })
    await save(`products/${now.id}`, { title: "Tray of today and tomorrow" })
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
  const PAGE = { title: "Made of", hero: { type: "none" }, layout: [{ blockType: "content" }] }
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
  }
  const listOf = (title: string) => (title.startsWith("two crafts") ? "crafts" : "itemTypes")

  const published = (title: string, skuWord: string, more: Body = {}) =>
    save("crafts", { title, skuWord, ...CRAFT, ...more, _status: "published" })

  // Payload checks each of them before it writes the first.
  it.each<[string, string, Body[], Body]>([
    [
      "a SKU for two products",
      "products",
      [{ title: "Lota one" }, { title: "Lota two" }],
      { sku: "STALL-TRY-581" },
    ],
    [
      "an address for two products that nobody has published",
      "products?draft=true",
      [
        { title: "Kulo one", _status: "draft" },
        { title: "Kulo two", _status: "draft" },
      ],
      { slug: "kulo" },
    ],
    [
      "an address for two pages",
      "pages",
      ["jhuri-one", "jhuri-two"].map((slug) => ({ ...PAGE, slug, _status: "published" })),
      { slug: "jhuri", _status: "published" },
    ],
    [
      "a title for two pages that take their address from it",
      "pages",
      ["madur-one", "madur-two"].map((slug) => ({ ...PAGE, slug, _status: "published" })),
      { title: "Madur", generateSlug: true, _status: "published" },
    ],
    [
      "a word for two crafts",
      "crafts",
      ["SOLAA", "SOLAB"].map((skuWord) => ({
        ...CRAFT,
        title: `Shola ${skuWord}`,
        skuWord,
        _status: "published",
      })),
      { skuWord: "SHOLA", _status: "published" },
    ],
    [
      "a code for two item types",
      "itemTypes",
      ["KLA", "KLB"].map((skuCode) => ({
        title: `Kula ${skuCode}`,
        slug: `kula-${skuCode}`,
        plural: "kulas",
        skuCode,
      })),
      { skuCode: "KUL" },
    ],
  ])("is given to one alone by one change to many: %s", async (_, route, all, given) => {
    const list = route.split("?")[0]!
    const ids = []
    for (const body of all)
      ids.push((await save(route, list === "products" ? productCalled("", { ...body }) : body)).id)
    const among = `${route}${route.includes("?") ? "&" : "?"}where[id][in]=${ids.join(",")}`
    const { body } = await call(PATCH, among, { body: given, token })
    expect([body.docs.length, body.errors.length], JSON.stringify(body.errors)).toEqual([1, 1])
    // The one that got it keeps it at the next change to both.
    const next = await call(PATCH, among, { body: given, token })
    expect(next.body.docs.map(({ id }: { id: number }) => id)).toEqual([body.docs[0].id])
  })

  it("a craft's word, which a draft asks for too late", async () => {
    const { id } = await published("Dokra of the stall", "STALLDOKRA")
    const draft = await save("crafts?draft=true", { title: "Another", _status: "draft" })
    const asks = { skuWord: "stalldokra", _status: "draft" }
    const says = { skuWord: "“Dokra of the stall” has this word already. Type another." }
    for (const autosave of ["", "&autosave=true"])
      expect(await wrong(PATCH, `crafts/${draft.id}?draft=true${autosave}`, asks)).toEqual(says)
    await save(`crafts/${draft.id}?draft=true`, { ...asks, skuWord: "STALLOTHER" })
    await save(`crafts/${id}`, { summary: "Cast in brass.", _status: "published" })
  })

  // An address follows the title as somebody types it, so a draft may pass through one that is taken.
  it("an address, which stays with the one that is published at it, whatever a draft is called", async () => {
    const PAGE = { hero: { type: "none" }, layout: [{ blockType: "content" }] }
    const lists: [string, Body][] = [
      ["crafts", { ...CRAFT, skuWord: "STALLPAPER" }],
      ["pages", PAGE],
    ]
    for (const [list, more] of lists) {
      const first = { title: "Paper", slug: "paper", ...more, _status: "published" }
      const { id } = await save(list, first)
      const draft = await save(`${list}?draft=true`, { title: "Pap", _status: "draft" })
      const asks = { title: "Paper", slug: "paper" }
      await save(`${list}/${draft.id}?draft=true`, { ...asks, _status: "draft" })
      await save(`${list}/${id}`, { title: "Paper and card", _status: "published" })
      const press = { ...more, ...asks, skuWord: "STALLCARD", _status: "published" }
      expect(await wrong(PATCH, `${list}/${draft.id}`, press), list).toEqual({
        slug: "“Paper and card” has this address already. Type another.",
      })
    }
  })

  it("a craft's word, which a copy has none of until it is given one", async () => {
    const { id } = await published("Pattachitra", "PATTA")
    const copy = (await call(POST, `crafts/${id}/duplicate`, { body: { _status: "draft" }, token }))
      .body.doc
    expect(copy).toMatchObject({ title: "Pattachitra", slug: "pattachitra-copy", skuWord: null })
    await save(`crafts/${id}`, { summary: "Painted scrolls.", _status: "published" })
    expect(await wrong(PATCH, `crafts/${copy.id}`, { _status: "published" })).toMatchObject({
      skuWord: expect.any(String),
    })
    await save(`crafts/${copy.id}`, { skuWord: "PATTB", _status: "published" })
  })

  it("an item type's code, which a copy has none of until it is given one", async () => {
    const fan = { title: "Hand fan", slug: "hand-fan", plural: "hand fans", skuCode: "HFN" }
    const { id } = await save("itemTypes", fan)
    const { status, body } = await call(POST, `itemTypes/${id}/duplicate`, { body: {}, token })
    expect(status, JSON.stringify(body)).toBe(200)
    expect(body.doc).toMatchObject({ title: "Hand fan", skuCode: null })
    await save(`itemTypes/${id}`, { plural: "fans" })
    const says = { skuCode: "Type three letters, such as SAR." }
    expect(await wrong(PATCH, `itemTypes/${body.doc.id}`, { plural: "others" })).toEqual(says)
    const { skuCode: _, ...without } = { ...fan, slug: "fan-without" }
    expect(await wrong(POST, "itemTypes", without)).toEqual(says)
    // Until then a product can't be told its SKU, and its panel says why.
    const sku = { sku: "STALL-HFN-001" }
    const made = await product("Fan of a copied kind", { itemType: body.doc.id, ...sku })
    const told = (await call(GET, `products/${made.id}/verdict`, { token })).body
    expect(told.needs).toMatchObject([{ label: "Item type", says: "Hand fan has no SKU code yet" }])
    await save(`itemTypes/${body.doc.id}`, { skuCode: "HFO" })
  })

  it("a craft's word, which a draft without a name has already", async () => {
    await save("crafts?draft=true", { skuWord: "SABAI", _status: "draft" })
    const sabai = { title: "Sabai", slug: "sabai", skuWord: "SABAI", ...CRAFT }
    expect(await wrong(POST, "crafts", { ...sabai, _status: "published" })).toEqual({
      skuWord: "“Untitled” has this word already. Type another.",
    })
  })

  it.each(Object.entries(lists))("%s", async (name, [first, second, says]) => {
    const { id } = await save(listOf(name), first)
    expect(await wrong(POST, listOf(name), second)).toEqual(says)
    // Its own are its own.
    await save(`${listOf(name)}/${id}`, first)
  })
})
