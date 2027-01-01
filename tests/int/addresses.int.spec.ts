import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"
import { addressNow } from "@/lib/data/old-addresses"

import { productCalled } from "../stack/product"
import { call } from "./call"
import { openStore } from "./owner"

// CAT-23: the address that a product was published at leads to it for good. The page that redirects is
// tests/e2e/frontend.e2e.spec.ts.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let owner: Awaited<ReturnType<typeof openStore>>
const at = (name: string) => addressNow({ payload }, `/products/${name}`)

beforeAll(async () => {
  owner = await openStore()
  payload = owner.payload
})

describe("an old address of a product", () => {
  it("leads to the newest after one change, a second and a third", async () => {
    const { id } = await owner.save("products", productCalled("Blue mat"))
    for (const slug of ["sea-mat", "sky-mat", "ocean-mat"])
      await owner.save(`products/${id}`, { slug })
    for (const old of ["blue-mat", "sea-mat", "sky-mat"])
      expect(await at(old), old).toBe("/products/ocean-mat")
    // Back where it began: the address is its own again, and leads nowhere else.
    await owner.save(`products/${id}`, { slug: "blue-mat" })
    expect(await at("ocean-mat")).toBe("/products/blue-mat")
  })

  it("is the product's who takes it later, and leads to that one once it moves too", async () => {
    const first = await owner.save("products", productCalled("Red tray"))
    await owner.save(`products/${first.id}`, { slug: "crimson-tray" })
    // A draft takes nothing from shoppers.
    const second = await owner.save("products?draft=true", { title: "Red tray", slug: "red-tray" })
    expect(await at("red-tray")).toBe("/products/crimson-tray")
    await owner.save(`products/${second.id}`, { _status: "published" })
    await owner.save(`products/${second.id}`, { slug: "rust-tray" })
    expect(await at("red-tray")).toBe("/products/rust-tray")
  })

  it("moves with a published change alone, also over a time when it was hidden", async () => {
    const { id } = await owner.save("products", productCalled("Green fan"))
    await owner.save(`products/${id}?draft=true`, { slug: "leaf-fan" })
    expect(await at("leaf-fan")).toBeNull()
    await owner.save(`products/${id}`, { _status: "draft" })
    expect(await at("green-fan")).toBeNull()
    await owner.save(`products/${id}`, { slug: "leaf-fan", _status: "published" })
    expect(await at("green-fan")).toBe("/products/leaf-fan")
  })

  it("gives nothing away of a product that is a draft, in the trash or deleted", async () => {
    const { id } = await owner.save("products", productCalled("Old vase"))
    await owner.save(`products/${id}`, { slug: "unseen-vase" })
    await owner.save(`products/${id}`, { _status: "draft" })
    expect(await at("old-vase")).toBeNull()
    await owner.save(`products/${id}`, { _status: "published" })
    expect(await at("old-vase")).toBe("/products/unseen-vase")
    await owner.save(`products/${id}`, { deletedAt: new Date().toISOString() })
    expect(await at("old-vase")).toBeNull()
    await payload.delete({ collection: "products", id, trash: true })
    expect(await at("old-vase")).toBeNull()
    expect(await at("never-there")).toBeNull()
  })

  it("is read by nobody but who runs the store", async () => {
    expect((await call(GET, "oldAddresses")).status).toBe(403)
    expect((await call(GET, "oldAddresses", owner)).status).toBe(200)
    const row = { address: "/products/x", leadsTo: { relationTo: "products", value: 1 } }
    expect((await call(POST, "oldAddresses", { body: row, token: owner.token })).status).toBe(403)
  })
})

it("a cart keeps a product whose address changed, since it holds the product's number", async () => {
  const { id } = await owner.save("products", productCalled("Long scarf"))
  const cart = await call(POST, "carts", { body: { items: [{ product: id, quantity: 1 }] } })
  await owner.save(`products/${id}`, { slug: "silk-scarf" })
  const read = await call(
    PATCH,
    `carts/${cart.body.doc.id}?depth=1&secret=${cart.body.doc.secret}`,
    { body: { items: [{ product: id, quantity: 2 }] } }
  )
  expect(read.body.doc.items).toMatchObject([{ product: { id, slug: "silk-scarf" }, quantity: 2 }])
})
