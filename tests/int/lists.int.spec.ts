import type { Payload } from "payload"
import { mergeListSearchAndWhere } from "payload/shared"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { DELETE, GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { forSaleBy } from "@/lib/data/for-sale"

import { listsFor, productCalled } from "../stack/product"
import { call } from "./call"
import { openStore } from "./owner"

// The lists of crafts, item types, categories and products, as the store owner looks after them (step 2, CAT-29 to
// CAT-32), by Payload's own API, which the admin panel calls.

const redraw = vi.hoisted(() => vi.fn<(path: string, type?: string) => void>())
vi.mock("next/cache", () => ({ revalidatePath: redraw }))

let payload: Payload
let owner: Awaited<ReturnType<typeof openStore>>
/** What a shopper has to see of a product beside its own facts. */
let lists: Awaited<ReturnType<typeof listsFor>>

beforeAll(async () => {
  owner = await openStore()
  payload = owner.payload
  lists = await listsFor(payload)
})

const KANTHA = { title: "Kantha", skuWord: "KANTHA", place: "Birbhum", summary: "Stitches." }

// CAT-30
describe("what products use can't be deleted", () => {
  const LISTS = [
    { list: "crafts", field: "craft", name: "this craft", data: KANTHA },
    {
      list: "itemTypes",
      field: "itemType",
      name: "this item type",
      data: { title: "Diary", plural: "diaries", skuCode: "DIA" },
    },
    { list: "categories", field: "category", name: "this category", data: { title: "Textiles" } },
    {
      list: "materials",
      field: "materials",
      name: "this material",
      data: { title: "Cotton", claims: ["cotton"] },
    },
    {
      list: "makingMethods",
      field: "makingMethod",
      name: "this making method",
      data: { title: "Hand embroidered", claims: ["hand_embroidered"] },
    },
  ] as const
  let count = 0

  it.each(LISTS)("in $list", async ({ list, field, name, data }) => {
    const used = await owner.save(list, { ...data, slug: `${list.toLowerCase()}-used` })
    const other = await owner.save(list, {
      ...data,
      title: "Other",
      skuCode: "OTH",
      skuWord: "OTHER",
      slug: `${list.toLowerCase()}-other`,
    })
    const product = (more: object) =>
      owner.save("products", {
        ...productCalled(`${list} ${(count += 1)}`),
        [field]: field === "materials" ? [used.id] : used.id,
        ...more,
      })
    const inUse = (many: string) =>
      `${many} ${name}, so it can’t be deleted. Drafts and products in the trash count too.`
    const says = async () => (await owner.refused(DELETE, `${list}/${used.id}`)).says

    const shown = await product({})
    expect(await says()).toBe(inUse("1 product has"))
    const draft = await product({ _status: "draft" })
    const thrown = await product({})
    await owner.save(`products/${thrown.id}`, { deletedAt: new Date().toISOString() })
    expect(await says()).toBe(inUse("3 products have"))
    // One that is published with another, and whose newest draft has this one.
    const moving = await product({ [field]: field === "materials" ? [other.id] : other.id })
    await owner.save(`products/${moving.id}?draft=true`, {
      [field]: field === "materials" ? [used.id] : used.id,
    })
    expect(await says()).toBe(inUse("4 products have"))
    expect((await owner.refused(DELETE, `${list}/${other.id}`)).says).toBe(inUse("1 product has"))

    // By a bulk delete, which the list makes of the rows that are ticked, and by the store's own code.
    const { status, body } = await call(DELETE, `${list}?where[id][in]=${used.id}`, owner)
    expect(status).toBe(400)
    expect(body.errors).toMatchObject([{ id: used.id, message: inUse("4 products have") }])
    await expect(payload.delete({ collection: list, id: used.id })).rejects.toThrow(
      inUse("4 products have")
    )
    expect((await call(GET, `${list}/${used.id}`, owner)).status).toBe(200)

    for (const { id } of [shown, draft, thrown, moving])
      await call(DELETE, `products/${id}?trash=true`, owner)
    expect((await call(DELETE, `${list}/${used.id}`, owner)).status).toBe(200)
    expect((await call(DELETE, `${list}/${other.id}`, owner)).status).toBe(200)
  })

  it("is never left without it by a product that is saved at the same moment", async () => {
    for (let round = 0; round < 5; round += 1) {
      const category = await owner.save("categories", { title: `Round ${round}` })
      const data = productCalled(`Racer ${round}`, { category: category.id })
      const [made, gone] = await Promise.all([
        payload.create({ collection: "products", data }).catch(() => null),
        payload.delete({ collection: "categories", id: category.id }).catch(() => null),
      ])
      // One of the two is refused.
      expect([made !== null, gone !== null].filter(Boolean)).toHaveLength(1)
      if (made)
        expect((await call(GET, `products/${made.id}?depth=0`, owner)).body.category).toBe(
          category.id
        )
    }
  })
})

// CAT-31
it("an item type asks for its name, plural and code at once, and its products are for sale as it is saved", async () => {
  const { fields } = await owner.refused(POST, "itemTypes", {})
  expect(Object.keys(fields).sort()).toEqual(["plural", "skuCode", "slug", "title"])
  const fan = await owner.save("itemTypes", {
    title: "Hand fan",
    plural: "hand fans",
    skuCode: "FAN",
  })
  const product = await owner.save(
    "products",
    productCalled("Palm fan", { ...lists, itemType: fan.id, sku: "STALL-FAN-001" })
  )
  expect(await forSaleBy(payload, "itemType")).toContain(fan.id)
  expect((await call(GET, `products/${product.id}`)).body.itemType.title).toBe("Hand fan")
})

// CAT-32
describe("the day that a product arrived", () => {
  const DAY = 24 * 60 * 60 * 1000
  const on = (time: number) => ({ arrivedOn: new Date(time).toISOString() })
  const LATER = "This day hasn’t come yet. Choose today or a day before it."

  it("is today or before it, by India's clock", async () => {
    await owner.save("products", productCalled("Came today", on(Date.now())))
    await owner.save("products", productCalled("Came last year", on(Date.now() - 300 * DAY)))
    const { status, fields } = await owner.refused(
      POST,
      "products",
      productCalled("Comes soon", on(Date.now() + 2 * DAY))
    )
    expect([status, fields]).toEqual([400, { arrivedOn: LATER }])
  })

  it("keeps a wrong day in a draft, and refuses it as the draft is published", async () => {
    const draft = await owner.save("products?draft=true", {
      title: "Soon",
      ...on(Date.now() + 2 * DAY),
    })
    const { fields } = await owner.refused(PATCH, `products/${draft.id}`, { _status: "published" })
    expect(fields).toEqual({ arrivedOn: LATER })
  })
})

// CAT-29
// A filter that is left out narrows nothing, and the whole catalogue would be changed, or deleted.
it("a filter by SKU that is no filter is refused as Payload refuses any other, and nothing is changed by it", async () => {
  await owner.save("products", productCalled("Kept as it is", { sku: "KEPT-CUP-001" }))
  const count = async () => (await payload.count({ collection: "products" })).totalDocs
  const before = await count()
  for (const shape of [
    "[FIELD][]=NONE",
    "[FIELD]=NONE",
    "[and][0][FIELD][]=NONE",
    "[or][0][FIELD]=NONE",
  ]) {
    const asked = (field: string) => `products?where${shape.replace("FIELD", field)}`
    for (const [handler, body] of [
      [DELETE, undefined],
      [PATCH, { title: "Changed by mistake" }],
    ] as const) {
      const given = { token: owner.token, ...(body && { body }) }
      const answers = [
        await call(handler, asked("title"), given),
        await call(handler, asked("sku"), given),
      ]
      expect(
        answers.map(({ status }) => status),
        shape
      ).toEqual([400, 400])
    }
  }
  expect(await count()).toBe(before)
  const changed = { title: { equals: "Changed by mistake" } }
  expect((await payload.count({ collection: "products", where: changed })).totalDocs).toBe(0)
})

it("the list of products finds one by a part of its title, its SKU or an option's SKU, the newest first", async () => {
  const kind = await owner.save("variantTypes", { name: "size", label: "Size" })
  const large = await owner.save("variantOptions", {
    label: "Large",
    value: "large",
    variantType: kind.id,
  })
  const first = await owner.save("products", productCalled("Found first", { sku: "FIND-BAG-001" }))
  const withOptions = { enableVariants: true, variantTypes: [kind.id] }
  const second = await owner.save("products", productCalled("Found second", withOptions))
  const option = { product: second.id, options: [large.id], priceInINR: 100, sku: "FIND-BAG-002" }
  await owner.save("variants", option)

  const { config: collectionConfig } = payload.collections.products
  /** What the list of the admin panel asks for, once something is typed in its search. */
  const found = async (search: string) => {
    const { docs } = await payload.find({
      collection: "products",
      draft: true,
      overrideAccess: false,
      sort: collectionConfig.defaultSort,
      user: { id: owner.id, collection: "users", roles: ["admin"] },
      where: mergeListSearchAndWhere({ collectionConfig, search, where: {} }),
    })
    return docs.map(({ id }) => id)
  }
  expect(await found("found")).toEqual([second.id, first.id])
  expect(await found("find-bag")).toEqual([second.id, first.id])
  expect(await found("BAG-001")).toEqual([first.id])
  expect(await found("BAG-002")).toEqual([second.id])
})

describe("the count of a product, changed from the list", () => {
  const countOf = async (id: number) => (await call(GET, `products/${id}`)).body.inventory
  const change = (id: number, count: unknown, openedAt?: string) =>
    call(PATCH, `products/${id}/count`, {
      body: { count },
      token: owner.token,
      ...(openedAt && { headers: { "x-opened-at": openedAt } }),
    })

  it("is what shoppers get at once, and changes nothing else", async () => {
    const before = await owner.save(
      "products",
      productCalled("A mat", { ...lists, inventory: 3, subtitle: "Woven" })
    )
    redraw.mockClear()
    const { status, body } = await change(before.id, 8, before.updatedAt)
    expect([status, body.count]).toEqual([200, 8])
    expect(await countOf(before.id)).toBe(8)
    expect((await call(GET, `products/${before.id}`)).body).toMatchObject({
      subtitle: "Woven",
      _status: "published",
    })
    expect(redraw).toHaveBeenCalled()
    // The list goes on from there.
    expect((await change(before.id, 0, body.updatedAt)).status).toBe(200)
    expect(await countOf(before.id)).toBe(0)
  })

  it("leaves a draft unpublished, and a newer draft over a published product a draft", async () => {
    const draft = await owner.save("products?draft=true", { title: "Unseen mat", inventory: 1 })
    expect((await change(draft.id, 2)).status).toBe(200)
    expect((await call(GET, `products/${draft.id}`)).status).toBe(404)

    const shown = await owner.save(
      "products",
      productCalled("Shown mat", { ...lists, inventory: 1 })
    )
    await owner.save(`products/${shown.id}?draft=true`, { title: "Unseen name" })
    expect((await change(shown.id, 6)).status).toBe(200)
    expect((await call(GET, `products/${shown.id}`)).body).toMatchObject({
      title: "Shown mat",
      inventory: 6,
    })
    const newest = await call(GET, `products/${shown.id}?draft=true`, owner)
    expect(newest.body).toMatchObject({ title: "Unseen name", inventory: 6, _status: "draft" })
  })

  it("is refused to a list that was opened before another save, and to whoever doesn't run the store", async () => {
    const tray = await owner.save("products", productCalled("A tray", { ...lists, inventory: 5 }))
    await owner.save(`products/${tray.id}`, { subtitle: "Of sabai" })
    const old = await change(tray.id, 9, tray.updatedAt)
    expect([old.status, old.body.errors[0].message]).toEqual([
      409,
      "This product changed in another tab. Reload to see it.",
    ])
    expect((await call(PATCH, `products/${tray.id}/count`, { body: { count: 9 } })).status).toBe(
      403
    )
    expect(await countOf(tray.id)).toBe(5)
  })

  it("is a whole number from 0", async () => {
    const { id } = await owner.save("products", productCalled("A bowl", { ...lists, inventory: 5 }))
    for (const wrong of [-1, 1.5, "many", null]) {
      const { status, body } = await change(id, wrong)
      expect([status, body.errors?.[0].message]).toEqual([
        400,
        "Type how many there are: a whole number, 0 or more.",
      ])
    }
    expect(await countOf(id)).toBe(5)
  })
})
