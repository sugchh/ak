import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { POST as askGraphQL } from "@/app/(payload)/api/graphql/route"
import { GET, POST } from "@/app/(payload)/api/[...slug]/route"

import { readProduct } from "@/lib/data/products"
import { factsOf, netQuantity } from "@/lib/product"

import { listsFor, optionOf, productCalled } from "../stack/product"
import { STORE } from "../stack/settings.mjs"
import { call } from "./call"
import { openStore, type Store } from "./owner"

// A product that is sold as options, and what each of them has of its own (step 2, CAT-69 to CAT-72), by Payload's own
// API, as the admin panel and a shopper ask it.

vi.mock("next/headers", () => ({ draftMode: () => Promise.resolve({ isEnabled: false }) }))
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

const context = { disableRevalidate: true }
let payload: Payload
let owner: Store
let lists: Awaited<ReturnType<typeof listsFor>>

beforeAll(async () => {
  owner = await openStore()
  ;({ payload } = owner)
  lists = await listsFor(payload)
})

/** A kind of choice, such as Size, with its values by their names. */
async function kindOf(label: string, ...values: string[]) {
  const kind = await owner.save("variantTypes", { name: label.toLowerCase(), label })
  const ids: number[] = []
  for (const value of values)
    ids.push((await owner.save("variantOptions", { label: value, value, variantType: kind.id })).id)
  return { id: kind.id, values: ids }
}

/** A whole product that is sold in two sizes, each option with what a case gives it of its own. */
async function basketIn(title: string, ...own: object[]) {
  const size = await kindOf("Size", ...own.map((_, at) => `Size ${at + 1}`))
  const product = await owner.save(
    "products",
    productCalled(title, { ...lists, enableVariants: true, variantTypes: [size.id] })
  )
  const options: number[] = []
  for (const [at, more] of own.entries())
    options.push(
      (await owner.save("variants", { ...optionOf(product.id, [size.values[at]!]), ...more })).id
    )
  return { id: product.id, slug: product.slug, size, options }
}

// CAT-70
it("an option holds its own measurements, parcel and what's included", async () => {
  const own = {
    sizes: [
      { measure: "diameter", centimetres: 26 },
      { measure: "chest", centimetres: 96, of: "lining" },
    ],
    included: [{ quantity: 1, item: "basket", note: "with its lid" }],
    notIncluded: ["cloth"],
    parcel: { grams: 900, length: 30, width: 30, height: 28 },
  }
  const { options } = await basketIn("Basket with its own", own)
  const { body } = await call(GET, `variants/${options[0]}?depth=0`, { token: owner.token })
  expect(body).toMatchObject(own)
})

// PRD-40, as a shopper's page reads it.
it("the page of a product has what holds for the option that it shows, and says which one that is", async () => {
  const both = [
    { quantity: 1, item: "basket" },
    { quantity: 1, item: "lid" },
  ]
  const { slug } = await basketIn(
    "Basket to open",
    { inventory: 0 },
    { included: both, notIncluded: ["cloth"] }
  )
  const product = await readProduct(slug)
  const facts = factsOf(product!).map(({ term, words }) => `${term}: ${words}`)
  expect(facts).toEqual([
    "Material: Wood",
    "Length: 30 cm",
    "Size: Size 2",
    "What’s included: One basket and one lid. Cloth not included.",
  ])
  expect(netQuantity(product!)).toBe("2\u00a0pieces")
})

// CAT-44, as for the product's own parcel: products.int.spec.ts.
describe("an option's parcel", () => {
  const GRAMS = 4217
  const ways = (id: number, product: number) => {
    const one = `variants/${id}`
    const many = `variants?where[id][equals]=${id}`
    return {
      reads: [
        one,
        `${one}?depth=2`,
        `${one}?draft=true`,
        `${one}?select[parcel]=true`,
        `${one}?select[parcel][grams]=true`,
        many,
        `${many}&select[parcel][grams]=true&draft=true&trash=true`,
        `products/${product}?depth=3`,
        `products/${product}?depth=3&populate[variants][parcel]=true`,
        `products/${product}?depth=3&select[variants]=true&joins[variants][limit]=5`,
      ],
      asks: [
        ...["parcel.grams", "parcel.length", "parcel.width", "parcel.height"].flatMap((path) => [
          `variants?where[${path}][exists]=true`,
          `variants?where[and][0][${path}][greater_than]=1`,
          `variants/count?where[${path}][greater_than]=1`,
          `variants?sort=${path}`,
          `variants?sort=-${path}`,
          `products?where[variants.${path}][greater_than]=1`,
          `products?sort=variants.${path}`,
          `products/${product}?joins[variants][where][${path}][greater_than]=1`,
          `products/${product}?joins[variants][sort]=${path}`,
        ]),
        "variants/versions",
        `variants/versions?where[parent][equals]=${id}`,
        "variants/versions?sort=version.parcel.grams",
      ],
    }
  }
  /** What GraphQL answers, as text. */
  const graph = async (query: string, token?: string) => {
    const answer = await askGraphQL(
      new Request(`${STORE}/api/graphql`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token && { authorization: `JWT ${token}` }),
        },
        body: JSON.stringify({ query }),
      })
    )
    return answer.text()
  }
  const PARCEL = "parcel { grams length width height }"

  it("is read by nobody but the store owner, in any way that Payload can be asked", async () => {
    const parcel = { grams: GRAMS, length: GRAMS, width: GRAMS, height: GRAMS }
    const { id, options } = await basketIn("Basket in secret", { parcel }, {})
    const [option] = options as [number]
    const shopper = { email: "shopper@example.test", password: "not-for-production" }
    await payload.create({ collection: "users", data: shopper, context })
    const signedIn: string = (await call(POST, "users/login", { body: shopper })).body.token
    const { reads, asks } = ways(option, id)
    const queries = [
      `{ Variant(id: ${option}) { id ${PARCEL} } }`,
      `{ Variants(where: { id: { equals: ${option} } }) { docs { id ${PARCEL} } } }`,
      `{ Product(id: ${id}) { id variants { docs { id ${PARCEL} } } } }`,
    ]

    const refused = [
      `{ Variants(where: { parcel__grams: { greater_than: 1 } }) { totalDocs } }`,
      `{ Variants(sort: "parcel.grams") { totalDocs } }`,
      `{ versionsVariants { docs { version { ${PARCEL} } } } }`,
    ]

    // The store owner reads it by each of them, so none is empty or refused for another reason.
    for (const route of reads) {
      const { body } = await call(GET, route, { token: owner.token })
      expect(JSON.stringify(body), route).toContain(String(GRAMS))
    }
    for (const query of queries)
      expect(await graph(query, owner.token), query).toContain(String(GRAMS))
    for (const route of asks)
      expect((await call(GET, route, { token: owner.token })).status, route).toBe(200)
    for (const query of refused)
      expect(await graph(query, owner.token), query).not.toContain('"errors"')

    for (const token of [undefined, signedIn]) {
      const who = token ? "a shopper" : "a stranger"
      for (const route of reads) {
        const { status, body } = await call(GET, route, { token })
        expect([200, 400, 403, 404], `${route}, for ${who}`).toContain(status)
        expect(JSON.stringify(body), `${route}, for ${who}`).not.toContain("parcel")
      }
      for (const route of asks) {
        const { status } = await call(GET, route, { token })
        expect([400, 403], `${route}, for ${who}: ${status}`).toContain(status)
      }
      for (const query of queries) {
        const answer = await graph(query, token)
        expect(answer, `${query}, for ${who}`).not.toContain(String(GRAMS))
      }
      for (const query of refused)
        expect(await graph(query, token), `${query}, for ${who}`).toContain('"errors"')
    }
  })
})
