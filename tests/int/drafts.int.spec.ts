import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { beforeAll, describe, expect, it } from "vitest"

import { GET, POST } from "@/app/(payload)/api/[...slug]/route"
import { POST as GRAPHQL } from "@/app/(payload)/api/graphql/route"

import { listsFor, optionOf, productCalled } from "../stack/product"
import { STORE } from "../stack/settings.mjs"
import { call } from "./call"

// A draft never shows to a shopper: not by Payload's own API either, which answers anyone. Each case asks as a
// stranger and as a shopper who has signed in, and looks for a word that only a draft holds.

const context = { disableRevalidate: true }
const SECRET = "Unseen"
let payload: Payload
/** Who asks, and the session that they ask with. */
const people = new Map<string, string | undefined>([["a stranger", undefined]])

/** A product that nobody has published, one in the trash, and one that has a draft newer than what was published. */
let hidden: number
let thrown: number
let changed: number
/** A craft that has a draft newer than what was published. */
let kantha: number
/** A published option of each of the first two, whose own title says the product's. */
let options: number[]

beforeAll(async () => {
  payload = await getPayload({ config })
  const password = "not-for-production"
  // The first user of a store is its admin.
  for (const email of ["owner@artisankatha.test", "asha@artisankatha.test"])
    await payload.create({ collection: "users", data: { email, password } })
  const asha = { email: "asha@artisankatha.test", password }
  people.set("a shopper", (await call(POST, "users/login", { body: asha })).body.token)

  const size = await payload.create({
    collection: "variantTypes",
    data: { name: "size", label: "Size" },
    context,
  })
  const large = await payload.create({
    collection: "variantOptions",
    data: { label: "Large", value: "large", variantType: size.id },
    context,
  })
  // Whole, so that nothing but their state keeps them from shoppers.
  const lists = await listsFor(payload)
  const create = async (title: string, more: Parameters<typeof productCalled>[1]) => {
    const data = productCalled(title, { ...lists, ...more })
    return (await payload.create({ collection: "products", data, context })).id
  }
  const withSizes = { enableVariants: true, variantTypes: [size.id] }
  hidden = await create(`${SECRET} tray`, { ...withSizes, _status: "draft" })
  thrown = await create(`${SECRET} mat`, withSizes)
  changed = await create("Bowl", {})
  const change = { collection: "products", context } as const
  const draft = { title: `${SECRET} bowl`, priceInINR: 77700 }
  await payload.update({ ...change, id: changed, data: draft, draft: true })

  const sell = async (product: number) => {
    const data = optionOf(product, [large.id])
    return (await payload.create({ collection: "variants", data, context })).id
  }
  options = [await sell(hidden), await sell(thrown)]
  await payload.update({ ...change, id: thrown, data: { deletedAt: new Date().toISOString() } })

  const layout = [{ blockType: "content" as const }]
  const page = { title: `${SECRET} page`, hero: { type: "none" as const }, layout }
  await payload.create({ collection: "pages", data: page, draft: true, context })

  const craft = { skuWord: "KANTHA", place: "Birbhum", summary: "Stitches." }
  const words = { ...craft, title: "Kantha", slug: "kantha", _status: "published" as const }
  const { id } = await payload.create({
    collection: "crafts",
    data: { ...words, thread: "running_stitch" },
    context,
  })
  const unseen = { title: `${SECRET} name`, slug: "unseen-name" }
  await payload.update({ collection: "crafts", id, data: unseen, draft: true, context })
  kantha = id
  // A word of its own, since a draft is refused another's (CAT-52).
  const made = { ...craft, title: `${SECRET} craft`, slug: "unseen-craft", skuWord: "UNSEEN" }
  await payload.create({ collection: "crafts", data: made, draft: true, context })
})

describe.each(["a stranger", "a shopper"])("%s", (who) => {
  const ask = (route: string) => call(GET, route, { token: people.get(who) })

  it("finds no draft and nothing in the trash, by its number, in a list, in a count or by a search", async () => {
    for (const asked of ["", "draft=true", "trash=true", "draft=true&trash=true"]) {
      for (const id of [hidden, thrown])
        expect((await ask(`products/${id}?${asked}`)).status, asked).toBe(404)
      expect(JSON.stringify((await ask(`products?${asked}`)).body), asked).not.toContain(SECRET)
      const found = `where[title][like]=${SECRET}&${asked}`
      expect((await ask(`products?${found}`)).body.docs, asked).toEqual([])
      expect((await ask(`products/count?${found}`)).body.totalDocs, asked).toBe(0)
    }
  })

  it("reads a product that has a newer draft as it was published", async () => {
    const { body } = await ask(`products/${changed}`)
    expect([body.title, body.priceInINR]).toEqual(["Bowl", 100000])
    const { docs } = (await ask("products")).body
    expect(docs.map(({ title }: { title: string }) => title)).toEqual(["Bowl"])
    // Payload answers a question for its draft with nothing, or with what was published.
    const { body: asked } = await ask(`products/${changed}?draft=true`)
    expect(JSON.stringify(asked)).not.toMatch(/Unseen|77700/)
  })

  it("reads no version, of a product, of an option or of a page", async () => {
    for (const list of ["products", "variants", "pages"] as const) {
      const { docs } = await payload.findVersions({ collection: list, depth: 0 })
      expect((await ask(`${list}/versions`)).status, list).toBe(403)
      expect((await ask(`${list}/versions/${docs[0]!.id}`)).status, list).toBe(403)
    }
  })

  // CAT-61: a craft saves itself as a draft too.
  it("reads a craft as it was published, and none that nobody has published", async () => {
    const { docs: read } = (await ask("crafts")).body
    const names = read.map(({ title }: { title: string }) => title)
    expect(names.sort()).toEqual(["Kantha", "Stall craft"])
    // Payload answers a question for drafts with nothing, or with what was published.
    for (const asked of ["crafts?draft=true", `crafts/${kantha}?draft=true`])
      expect(JSON.stringify((await ask(asked)).body), asked).not.toMatch(/Unseen|unseen/)
    const { docs } = await payload.findVersions({ collection: "crafts", depth: 0 })
    expect((await ask("crafts/versions")).status).toBe(403)
    expect((await ask(`crafts/versions/${docs[0]!.id}`)).status).toBe(403)
  })

  it("finds no option of a product that is a draft or in the trash", async () => {
    for (const id of options) expect((await ask(`variants/${id}`)).status).toBe(404)
    for (const asked of ["", "?draft=true", "?trash=true"])
      expect((await ask(`variants${asked}`)).body.docs, asked).toEqual([])
  })

  it("finds none by GraphQL", async () => {
    const query = `{
      Shown: Products { docs { title } }
      Products(draft: true) { docs { title } }
      Variants(draft: true) { docs { title } }
      versionsProducts { docs { version { title } } }
    }`
    const token = people.get(who)
    const answer = await GRAPHQL(
      new Request(`${STORE}/api/graphql`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token && { authorization: `JWT ${token}` }),
        },
        body: JSON.stringify({ query }),
      })
    )
    const { data } = await answer.json()
    expect(data).toMatchObject({ Shown: { docs: [{ title: "Bowl" }] }, Variants: { docs: [] } })
    expect(JSON.stringify(data)).not.toContain(SECRET)
  })

  it("learns no more of one from a cart that it was put into than its number", async () => {
    const items = [{ product: hidden, variant: options[0], quantity: 1 }]
    const { body } = await call(POST, "carts?depth=2", { body: { items }, token: people.get(who) })
    expect(JSON.stringify(body)).not.toContain(SECRET)
  })
})
