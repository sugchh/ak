import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { DELETE, GET, PATCH } from "@/app/(payload)/api/[...slug]/route"
import { POST } from "@/app/(payload)/api/graphql/route"

import { STORE } from "../stack/settings.mjs"
import { productCalled } from "../stack/product"
import { call } from "./call"
import { openStore } from "./owner"

// A filter that says nothing finds the whole list, and a change or a deletion by it changes or empties that list. A
// script of the store owner's comes to one where a name or a value of its own is missing.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let token: string

beforeAll(async () => {
  ;({ payload, token } = await openStore())
  await payload.create({
    collection: "products",
    data: productCalled("A bowl"),
    context: { disableRevalidate: true },
  })
  await payload.create({
    collection: "makingMethods",
    data: { title: "Hand painted", claims: ["hand_painted"] },
  })
  // The package that makes the tests' tables gives every text a few names more, and Payload takes those of a filter
  // that is a text for what it asks. In production nothing does that, and the filter asks nothing.
  for (const name of Object.keys(String.prototype)) Reflect.deleteProperty(String.prototype, name)
})

const LISTS = ["products", "makingMethods"] as const
const count = async (collection: (typeof LISTS)[number], where = {}) =>
  (await payload.count({ collection, where })).totalDocs

const NO_FILTERS = [
  "[title]=",
  "[title]=A bowl",
  "[title][]=A bowl",
  "[sku]=",
  "[or]=",
  "[and]=",
  "[or]=A bowl",
  "[or][0]=",
  "[or][0][title]=",
  "[and][0][or][0][title]=A bowl",
  "=7",
  '="title"',
  '={"title":null}',
  '={"or":[null]}',
  "=[]",
]
const SAY_NOTHING = [
  "={}",
  '={"title":{}}',
  '={"or":[{"title":{"like":""}},{"title":{"like":"bowl"}}]}',
  '={"or":[]}',
  '={"and":[{},{"or":[{}]}]}',
  "[title][like]=",
  "[title][contains]=",
]

describe("what is no filter", () => {
  it.each(NO_FILTERS)(
    "is refused, and nothing is read, changed or deleted by where%s",
    async (shape) => {
      for (const list of LISTS) {
        const before = await count(list)
        expect((await call(GET, `${list}?where${shape}`, { token })).status).toBe(400)
        const body = { title: "Changed by mistake" }
        expect((await call(PATCH, `${list}?where${shape}`, { body, token })).status).toBe(400)
        expect((await call(DELETE, `${list}?where${shape}`, { token })).status).toBe(400)
        expect(await count(list)).toBe(before)
        expect(await count(list, { title: { equals: "Changed by mistake" } })).toBe(0)
      }
    }
  )
  it("is refused in every list", async () => {
    for (const { slug } of payload.config.collections.filter(
      ({ slug }) => !slug.startsWith("payload-")
    ))
      expect((await call(DELETE, `${slug}?where[id]=`, { token })).status, slug).toBe(400)
  })
})

// Its types take no text for a filter, and a null in one fails.
describe("by GraphQL", () => {
  const asked = async (query: string) => {
    const headers = { "content-type": "application/json", authorization: `JWT ${token}` }
    const body = JSON.stringify({ query })
    const answer = await POST(
      new Request(`${STORE}/api/graphql`, { method: "POST", headers, body })
    )
    return answer.json()
  }
  it.each(["{title: null}", "{OR: [null]}", '{title: ""}'])(
    "nothing is read by %s",
    async (where) => {
      const { data, errors } = await asked(`{ Products(where: ${where}) { docs { title } } }`)
      expect(data?.Products ?? null).toBeNull()
      expect(errors.length).toBeGreaterThan(0)
    }
  )
  it("nothing is changed or deleted by any filter", async () => {
    const { data } = await asked("{ __schema { mutationType { fields { name args { name } } } } }")
    const all: { name: string; args: { name: string }[] }[] = data.__schema.mutationType.fields
    expect(all.map(({ name }) => name)).toContain("deleteProduct")
    expect(all.filter(({ args }) => args.some(({ name }) => name === "where"))).toEqual([])
  })
})

describe("a filter that says nothing", () => {
  it.each(SAY_NOTHING)(
    "finds all to read, and nothing to change or delete: where%s",
    async (shape) => {
      for (const list of LISTS) {
        const before = await count(list)
        const read = await call(GET, `${list}?where${encodeURI(shape)}`, { token })
        expect([read.status, read.body.totalDocs]).toEqual([200, before])
        const body = { title: "Changed by mistake" }
        expect((await call(PATCH, `${list}?where${shape}`, { body, token })).status).toBe(400)
        expect((await call(DELETE, `${list}?where${shape}`, { token })).status).toBe(400)
        expect(await count(list)).toBe(before)
        expect(await count(list, { title: { equals: "Changed by mistake" } })).toBe(0)
      }
    }
  )
})

it("one that says something finds what it says, also beside one that says nothing", async () => {
  const body = { care: "Wipe it." }
  for (const shape of [
    "[title][equals]=A bowl",
    "[or][0][title][like]=bowl",
    "[id][not_equals]=",
    '={"and":[{},{"title":{"like":"bowl"}}]}',
  ]) {
    const { status, body: answer } = await call(PATCH, `products?where${shape}`, { body, token })
    expect([status, answer.docs.length], shape).toEqual([200, 1])
  }
})
