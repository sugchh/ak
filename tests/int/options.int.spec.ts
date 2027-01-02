import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { POST as askGraphQL } from "@/app/(payload)/api/graphql/route"
import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { WITHOUT_SIZE } from "@/lib/field-address"
import { readProduct } from "@/lib/data/products"
import { factsOf, netQuantity } from "@/lib/product"

import { kindOf, listsFor, optionOf, productCalled } from "../stack/product"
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

const remove = (kind: number) => payload.delete({ collection: "variantTypes", id: kind, context })

/** A whole product that is sold in sizes, an option for each of `own`, with what that one has of its own. */
async function basketIn(title: string, own: object[], more: object = {}) {
  const size = await kindOf(payload, "Size", ...own.map((_, at) => `Size ${at + 1}`))
  const product = await owner.save(
    "products",
    productCalled(title, { ...lists, enableVariants: true, variantTypes: [size.id], ...more })
  )
  const options: number[] = []
  for (const [at, ofIt] of own.entries())
    options.push(
      (await owner.save("variants", { ...optionOf(product.id, [size.values[at]!]), ...ofIt })).id
    )
  return { id: product.id, slug: product.slug, size, options }
}

// CAT-69
describe("what the options of a product differ in", () => {
  const WORDS =
    "The options of a product differ in one thing alone, such as Size. Keep one of these, and take the others away."
  const kindsOf = async (id: number) => {
    const { body } = await call(GET, `products/${id}?depth=0`, { token: owner.token })
    return [body.title, body.variantTypes, body.variants.docs.length]
  }

  it("is one thing, and a product with two is refused as it is published", async () => {
    const [size, piece] = [await kindOf(payload, "Size"), await kindOf(payload, "Blouse piece")]
    const inTwo = {
      ...productCalled("Saree by two things", lists),
      ...{ enableVariants: true, variantTypes: [size.id, piece.id] },
    }
    expect(await owner.wrong(POST, "products", inTwo)).toEqual({ variantTypes: WORDS })
    // A draft is saved with whatever it holds, and its form says what Publish would refuse.
    const { id } = await owner.save("products?draft=true", { ...inTwo, _status: "draft" })
    const { body } = await call(GET, `products/${id}/verdict`, { token: owner.token })
    expect(body.needs).toContainEqual(
      expect.objectContaining({ label: "What its options differ in", says: WORDS })
    )
    await owner.save(`products/${id}`, { _status: "published", variantTypes: [size.id] })
  })

  it("says so in a product that has two from before, which loses nothing by a save", async () => {
    const { id, size, options } = await basketIn("Basket from before", [{}, {}])
    const lid = await kindOf(payload, "Lid", "With", "Without")
    const both = [size.id, lid.id]
    // As it was saved while the field took any number of them.
    const { flattenedFields } = payload.collections.products.config
    const field = flattenedFields.find(({ name }) => name === "variantTypes") as {
      validate: () => true
    }
    const check = vi.spyOn(field, "validate").mockReturnValue(true)
    await owner.save(`products/${id}`, { variantTypes: both })
    check.mockRestore()
    for (const [at, option] of options.entries())
      await owner.save(`variants/${option}`, { options: [size.values[at]!, lid.values[at]!] })
    const product = `products/${id}`
    const renamed = { title: "Basket, renamed", _status: "published" }
    expect(await owner.wrong(PATCH, product, renamed)).toEqual({ variantTypes: WORDS })
    expect(await kindsOf(id)).toEqual(["Basket from before", both, 2])
    expect((await call(GET, product)).status, "what shoppers see").toBe(200)

    // With one of them taken away it is saved, and so is each option, whatever else it was chosen by.
    await owner.save(product, { ...renamed, variantTypes: [lid.id] })
    expect(await kindsOf(id)).toEqual(["Basket, renamed", [lid.id], 2])
    await owner.save(`variants/${options[0]}`, { inventory: 4 })
  })
})

// CAT-69, CAT-12 and CAT-52. The plugin's field keeps the value of a kind that the product had before.
it("an option without a value of its product's kind hides the product, and is named by the one that it has", async () => {
  const { id, size, options } = await basketIn("Basket of another kind", [{}])
  const [option] = options as [number]
  const lid = await kindOf(payload, "Lid", "With its lid")
  const isSeen = async () => (await call(GET, `products/${id}`)).status === 200
  expect(await isSeen()).toBe(true)
  for (const variantTypes of [[lid.id], []]) {
    await owner.save(`products/${id}`, { variantTypes })
    expect(await isSeen(), JSON.stringify(variantTypes)).toBe(false)
  }
  await owner.save(`products/${id}`, { variantTypes: [lid.id] })
  const both = [...size.values, ...lid.values]
  const { sku } = await owner.save(`variants/${option}`, { options: both })
  const same = productCalled("Same code", { sku: String(sku) })
  expect(await isSeen()).toBe(true)
  expect(await owner.wrong(POST, "products", same)).toEqual({
    sku: "“Basket of another kind” has this SKU already, for its option With its lid. Type another.",
  })
  // Postgres keeps a kind that has values, and the admin panel puts it in the trash.
  const deletedAt = new Date().toISOString()
  await owner.save(`variantTypes/${lid.id}`, { deletedAt })
  expect(await isSeen(), "once the kind is in the trash").toBe(false)
})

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
  const { options } = await basketIn("Basket with its own", [own])
  const { body } = await call(GET, `variants/${options[0]}?depth=0`, { token: owner.token })
  expect(body).toMatchObject(own)
})

// PRD-40, as a shopper's page reads it.
it("the page of a product has what holds for the option that it shows, and says which one that is", async () => {
  const both = [
    { quantity: 1, item: "basket" },
    { quantity: 1, item: "lid" },
  ]
  const { slug } = await basketIn("Basket to open", [
    { inventory: 0 },
    { included: both, notIncluded: ["cloth"] },
  ])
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
    const { id, options } = await basketIn("Basket in secret", [{ parcel }, {}])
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

// CAT-8, by what holds for each option.
it("the list narrows to the products of which something is sold without a size, and to no other", async () => {
  const sizes = [{ measure: "length", centimetres: 30 }]
  const zero = [{ measure: "length", centimetres: 0 }]
  const none: number[] = []
  const wanted = [
    owner.save("products", productCalled("Without a size", { sizes: none as never })),
    basketIn("Left without one", [{ sizes }, {}], { sizes: none }),
    basketIn("With a size of 0", [{ sizes: zero }, {}]),
    basketIn("Left with a 0", [{ sizes }, {}], { sizes: zero }),
    basketIn("Sold as itself again, without one", [{ sizes }], {
      ...{ enableVariants: false, sizes: none },
    }),
    basketIn("Of no option yet", [{ sizes, _status: "draft" }], { sizes: none }),
  ]
  const others = [
    owner.save("products", productCalled("With its size")),
    basketIn("With a size for each", [{ sizes }, { sizes }], { sizes: none }),
    basketIn("With a size in place of a 0", [{ sizes }], { sizes: zero }),
    basketIn("With the product's size", [{}, {}]),
    basketIn("Sold as itself again", [{ sizes: zero }], { enableVariants: false }),
  ]
  const ids = async (made: Promise<{ id: number }>[]) =>
    (await Promise.all(made)).map(({ id }) => id)
  const [found, left] = [await ids(wanted), await ids(others)]
  const ask = `products?depth=0&draft=true&limit=100&${WITHOUT_SIZE}`
  const { body } = await call(GET, ask, { token: owner.token })
  const listed: number[] = body.docs.map(({ id }: { id: number }) => id)
  expect(listed.filter((id) => [...found, ...left].includes(id)).sort()).toEqual(found.sort())
})
