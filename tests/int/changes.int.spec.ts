import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { productCalled } from "../stack/product"
import { call } from "./call"
import { openStore, signUp } from "./owner"

// CAT-49: who last changed a price, a stock count or a Business detail, and when. What is kept is of the change
// itself: a later save that leaves the value as it was says nothing of it.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let asha: Awaited<ReturnType<typeof signUp>>
let bela: Awaited<ReturnType<typeof signUp>>

beforeAll(async () => {
  const owner = await openStore()
  payload = owner.payload
  asha = await signUp(payload, { email: "asha@artisankatha.test", name: "Asha" })
  bela = await signUp(payload, { email: "bela@artisankatha.test" })
})

type Last = Record<string, { by: string; at: string }>
/** What the form says under its fields: who last changed each, by its name. */
const last = async (of: string) =>
  (await call(GET, `changes/last?${of}`, { token: asha.token })).body as Last
const names = (changes: Last) =>
  Object.fromEntries(Object.entries(changes).map(([field, { by }]) => [field, by]))

describe("a product", () => {
  it("says who last changed its price and who its count, whoever saved it since", async () => {
    const before = Date.now()
    const { id } = await asha.save("products", productCalled("A bowl", { inventory: 3 }))
    const of = `of=products&document=${id}`
    expect(names(await last(of))).toEqual({ priceInINR: "Asha", inventory: "Asha" })

    await bela.save(`products/${id}`, { priceInINR: 90000 })
    const changed = await last(of)
    // Nobody who has typed no name is without one.
    expect(names(changed)).toEqual({ priceInINR: "bela@artisankatha.test", inventory: "Asha" })
    expect(Date.parse(changed["priceInINR"]!.at)).toBeGreaterThanOrEqual(before)

    await asha.save(`products/${id}`, { subtitle: "Of clay", priceInINR: 90000 })
    expect(await last(of)).toEqual(changed)
  })

  it("says it of a draft that changed the price, and not of whoever published it", async () => {
    const { id } = await asha.save("products", productCalled("A tray"))
    await bela.save(`products/${id}?draft=true`, { priceInINR: 80000 })
    await asha.save(`products/${id}`, { _status: "published" })
    expect(names(await last(`of=products&document=${id}`))).toMatchObject({
      priceInINR: "bela@artisankatha.test",
    })
  })

  it("says it of a count that was changed from the list, and of a version that was brought back", async () => {
    const { id } = await asha.save("products", productCalled("A mat", { inventory: 2 }))
    await call(PATCH, `products/${id}/count`, { body: { count: 7 }, token: bela.token })
    expect(names(await last(`of=products&document=${id}`))).toEqual({
      priceInINR: "Asha",
      inventory: "bela@artisankatha.test",
    })
    const { docs } = await payload.findVersions({
      collection: "products",
      where: { and: [{ parent: { equals: id } }, { "version.inventory": { equals: 2 } }] },
    })
    const back = await call(POST, `products/versions/${docs[0]!.id}`, { token: asha.token })
    expect(back.status).toBe(200)
    expect(names(await last(`of=products&document=${id}`))).toMatchObject({ inventory: "Asha" })
  })

  it("says it of each of its options", async () => {
    const kind = await asha.save("variantTypes", { name: "size", label: "Size" })
    const large = await asha.save("variantOptions", {
      label: "Large",
      value: "large",
      variantType: kind.id,
    })
    const product = await asha.save(
      "products",
      productCalled("A rug", { enableVariants: true, variantTypes: [kind.id] })
    )
    const { id } = await asha.save("variants", {
      product: product.id,
      options: [large.id],
      priceInINR: 50000,
      inventory: 1,
    })
    await bela.save(`variants/${id}`, { inventory: 4 })
    expect(names(await last(`of=variants&document=${id}`))).toEqual({
      priceInINR: "Asha",
      inventory: "bela@artisankatha.test",
    })
  })
})

it("Business details say who last changed each of them", async () => {
  expect(await last("of=business")).toEqual({})
  const { body: business } = await call(GET, "globals/business", { token: asha.token })
  await asha.save("globals/business", { ...business, supportHours: "9 am to 5 pm" })
  await bela.save("globals/business", {
    ...business,
    supportHours: "9 am to 5 pm",
    gstin: "19ACZFS8610F1ZH",
  })
  // What nobody changed has nobody's name, though the first save keeps it too.
  expect(names(await last("of=business"))).toEqual({
    supportHours: "Asha",
    gstin: "bela@artisankatha.test",
  })
})

it("the store's own change names nobody, and someone who has left is gone from none", async () => {
  const { id } = await payload.create({
    collection: "products",
    data: productCalled("A fan"),
    context: { disableRevalidate: true },
  })
  expect(names(await last(`of=products&document=${id}`))).toMatchObject({ priceInINR: "The store" })
  const gone = await signUp(payload, { email: "gone@artisankatha.test", name: "Chitra" })
  await gone.save(`products/${id}`, { priceInINR: 1000 })
  await payload.delete({ collection: "users", id: gone.id })
  expect(names(await last(`of=products&document=${id}`))).toMatchObject({ priceInINR: "Chitra" })
})

it("only who runs the store reads the record, and nobody writes it", async () => {
  expect((await call(GET, "changes")).status).toBe(403)
  expect((await call(GET, "changes/last?of=business")).status).toBe(403)
  const row = { of: "business", field: "gstin", by: "Nobody" }
  expect((await call(POST, "changes", { body: row, token: asha.token })).status).toBe(403)
  const { docs } = (await call(GET, "changes?limit=1", { token: asha.token })).body
  expect(
    (await call(PATCH, `changes/${docs[0].id}`, { body: { by: "Nobody" }, token: asha.token }))
      .status
  ).toBe(403)
})
