import type { Payload, TypedUser, Where } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { lettersOf, productCalled } from "../stack/product"
import { call } from "./call"
import { openStore } from "./owner"

// CAT-22 and CAT-50: a save from a form that was opened before someone else's save is refused. The admin panel says
// with each save which state its form was opened on (src/lib/opened-at.ts), as these cases do by hand.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

const context = { disableRevalidate: true }
let payload: Payload
let token: string

beforeAll(async () => {
  ;({ payload, token } = await openStore())
})

/** One document or setting, as two tabs of the admin panel have it open. */
type Form = Readonly<{
  what: string
  /** Its address in the API, once it is there. */
  make: () => Promise<string>
  field: string
  refusal: string
  /** Whether it saves itself as a draft while it is typed in. */
  savesItself?: boolean
}>

const PAGE = { title: "Care", hero: { type: "none" }, layout: [{ blockType: "content" }] }
const CRAFT = { title: "Kantha", place: "Birbhum", summary: "Stitches." }
const DIARY = { title: "Diary", plural: "diaries" }
const MATERIAL = (letters: string) => ({ title: `Material ${letters}` })
let count = 0
const made = (list: string, dataOf: (letters: string) => object) => async () => {
  // No two of them may share an address, a word or a code.
  const slug = `${list.toLowerCase()}-${(count += 1)}`
  const { status, body } = await call(POST, list, {
    body: { ...dataOf(lettersOf(count)), slug, _status: "published" },
    token,
  })
  expect(status, JSON.stringify(body)).toBe(201)
  return `${list}/${body.doc.id}`
}
const inTab = (what: string) => `This ${what} changed in another tab. Reload to see it.`

const FORMS: Form[] = [
  {
    what: "a product",
    make: made("products", (letters) => productCalled("Apron", { sku: `APRON-${letters}-001` })),
    field: "subtitle",
    refusal: inTab("product"),
  },
  {
    what: "a page",
    make: made("pages", () => PAGE),
    field: "title",
    refusal: inTab("page"),
    savesItself: true,
  },
  {
    what: "a craft",
    make: made("crafts", (letters) => ({ ...CRAFT, skuWord: `CRAFT${letters}` })),
    field: "summary",
    refusal: inTab("craft"),
    savesItself: true,
  },
  {
    what: "an item type",
    make: made("itemTypes", (skuCode) => ({ ...DIARY, skuCode })),
    field: "plural",
    refusal: inTab("item type"),
  },
  {
    what: "Business details",
    make: () => Promise.resolve("globals/business"),
    field: "supportHours",
    refusal: "Business details changed in another tab. Reload to see the change.",
  },
]

const handlerOf = (address: string) => (address.startsWith("globals/") ? POST : PATCH)
/** Opens its form: the state that the form holds. Nobody may have saved a setting yet. */
async function open(address: string) {
  const { body } = await call(GET, `${address}?draft=true&depth=0`, { token })
  return String(body.updatedAt ?? "never")
}
/** Presses Save in a form, or lets it save itself. */
async function save(address: string, openedAt: string | undefined, body: object, draft = false) {
  const asked = draft ? "?draft=true&autosave=true" : ""
  const answer = await call(handlerOf(address), `${address}${asked}`, {
    body: { ...body, _status: draft ? "draft" : "published" },
    token,
    ...(openedAt && { headers: { "x-opened-at": openedAt } }),
  })
  const doc = answer.body.doc ?? answer.body.result
  return {
    status: answer.status,
    says: answer.body.errors?.[0]?.message as string | undefined,
    openedAt: String(doc?.updatedAt),
  }
}
const read = async (address: string, field: string) =>
  (await call(GET, `${address}?draft=true&depth=0`, { token })).body[field]

describe.each(FORMS)("$what", ({ make, field, refusal }) => {
  it("is saved by the tab that has its newest state, as often as it is pressed", async () => {
    const address = await make()
    let at = await open(address)
    for (const words of ["one", "two", "three"]) {
      const saved = await save(address, at, { [field]: words })
      expect(saved.status, saved.says).toBe(200)
      at = saved.openedAt
      expect(await open(address)).toBe(at)
    }
    expect(await read(address, field)).toBe("three")
  })

  it("refuses the save of a tab that was opened before another tab's, and keeps the other's", async () => {
    const address = await make()
    const [one, other] = [await open(address), await open(address)]
    expect((await save(address, other, { [field]: "theirs" })).status).toBe(200)
    expect(await save(address, one, { [field]: "mine" })).toMatchObject({
      status: 409,
      says: refusal,
    })
    expect(await read(address, field)).toBe("theirs")
  })

  it("lets one of two saves at the same moment pass", async () => {
    const address = await make()
    const at = await open(address)
    const words = ["a", "b", "c", "d", "e"]
    const all = await Promise.all(words.map((word) => save(address, at, { [field]: word })))
    expect(all.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409, 409])
    expect(await read(address, field)).toBe(words[all.findIndex(({ status }) => status === 200)])
  })

  it("doesn't refuse a save by the store's own code, which opened no form", async () => {
    const address = await make()
    const at = await open(address)
    await save(address, at, { [field]: "theirs" })
    expect((await save(address, undefined, { [field]: "the store's" })).status).toBe(200)
    expect(await read(address, field)).toBe("the store's")
  })
})

describe.each(FORMS.filter(({ savesItself }) => savesItself))(
  "$what, as it saves itself",
  ({ make, field, refusal }) => {
    it("is refused to an old tab as a draft too, and as it is published", async () => {
      const address = await make()
      const [one, other] = [await open(address), await open(address)]
      let at = other
      for (const words of ["t", "th", "theirs"])
        at = (await save(address, at, { [field]: words }, true)).openedAt
      expect(await save(address, one, { [field]: "mine" }, true)).toMatchObject({
        status: 409,
        says: refusal,
      })
      // What was published is older than the draft, and so is a form that was opened on it.
      expect((await save(address, one, { [field]: "mine" })).status).toBe(409)
      expect((await save(address, at, { [field]: "theirs" })).status).toBe(200)
    })
  }
)

it("a setting that nobody had saved yet is refused to a tab that was opened before the first save", async () => {
  expect(await open("globals/header")).toBe("never")
  const sentence = (words: string) => ({ announcement: [{ sentence: words }] })
  expect((await save("globals/header", "never", sentence("theirs"))).status).toBe(200)
  expect(await save("globals/header", "never", sentence("mine"))).toMatchObject({
    status: 409,
    says: "Header changed in another tab. Reload to see the change.",
  })
})

it("an option is refused as its product is, and says so by itself", async () => {
  const size = await payload.create({
    collection: "variantTypes",
    data: { name: "size", label: "Size" },
  })
  const large = await payload.create({
    collection: "variantOptions",
    data: { label: "Large", value: "large", variantType: size.id },
  })
  const product = await payload.create({
    collection: "products",
    data: productCalled("Tray", { enableVariants: true, variantTypes: [size.id] }),
    context,
  })
  const option = { product: product.id, options: [large.id], priceInINR: 100 }
  const address = await made("variants", () => option)()
  const at = await open(address)
  expect((await save(address, at, { priceInINR: 200 })).status).toBe(200)
  expect((await save(address, at, { priceInINR: 300 })).status).toBe(409)
  expect(await read(address, "priceInINR")).toBe(200)
})

// A bulk edit reads everything that it changes first, and then writes each of them back whole.
it("a bulk edit and a save of one of them at the same moment are both kept", async () => {
  const addresses = []
  for (let at = 0; at < 6; at += 1)
    addresses.push(
      await made("products", (letters) =>
        productCalled("Cup", { sku: `CUP-${letters}-001`, subtitle: null })
      )()
    )
  const ids = addresses.map((address) => address.split("/")[1])
  const among = `products?where[id][in]=${ids.join(",")}`
  for (let round = 1; round <= 5; round += 1) {
    const one = addresses[round]!
    const counted = addresses[round - 1]!
    const answers = await Promise.all([
      call(PATCH, among, { body: { hsCode: `69${round}` }, token }),
      // Without the state that its form was opened on: the bulk edit may come first, and would make that one old.
      save(one, undefined, { subtitle: `Round ${round}` }),
      call(PATCH, `${counted}/count`, { body: { count: round }, token }),
    ])
    expect(
      answers.map(({ status }) => status),
      JSON.stringify(answers)
    ).toEqual([200, 200, 200])
    expect(await read(one, "subtitle"), `round ${round}`).toBe(`Round ${round}`)
    expect(await read(counted, "inventory"), `round ${round}`).toBe(round)
    for (const address of addresses) expect(await read(address, "hsCode")).toBe(`69${round}`)
  }
})

describe("a change to many documents that is still at work", () => {
  /** Changes all of a list that this person may change, or one of it, and isn't done with it while `meanwhile` runs. */
  async function whileChanging(
    asked: { collection: "carts" | "addresses" | "materials"; data: object; where: Where },
    user: TypedUser | null,
    meanwhile: (ids: number[]) => Promise<void>
  ) {
    const transactionID = (await payload.db.beginTransaction())!
    try {
      const req = { transactionID, context, ...(user && { user }) }
      const { docs } = await payload.update({ ...asked, overrideAccess: !user, req })
      await meanwhile(docs.map(({ id }) => id))
    } finally {
      await payload.db.rollbackTransaction(transactionID)
    }
  }

  it("holds up a save of anything in the list, where it is by somebody who may change all of it", async () => {
    const [clay, mud] = [await made("materials", MATERIAL)(), await made("materials", MATERIAL)()]
    const id = Number(clay.split("/")[1])
    const asked = {
      collection: "materials",
      data: { title: "Clay" },
      where: { id: { equals: id } },
    }
    await whileChanging({ ...asked, collection: "materials" }, null, async (ids) => {
      expect(ids).toEqual([id])
      expect((await save(mud, undefined, { title: "Mud" })).status).toBe(409)
    })
    expect((await save(mud, undefined, { title: "Mud" })).status).toBe(200)
  })

  // They make as many as they like, and would hold up everybody's for as long as it takes to change all of theirs.
  it.each([
    ["carts", { currency: "INR" }],
    ["addresses", { country: "IN" }],
  ] as const)("holds up nobody else's %s, where it is of a shopper's own", async (list, data) => {
    const shopper = async (name: string) => {
      const login = { email: `${name}-${list}@artisankatha.test`, password: "not-for-production" }
      const made = await payload.create({ collection: "users", data: login })
      const user: TypedUser = { ...made, collection: "users" }
      const { token: own } = (await call(POST, "users/login", { body: login })).body
      const { body } = await call(POST, list, { body: { ...data, customer: made.id }, token: own })
      return { user, token: own, id: Number(body.doc.id) }
    }
    const [asha, bina] = [await shopper("asha"), await shopper("bina")]
    const asked = { collection: list, data, where: { id: { exists: true } } }
    await whileChanging(asked, asha.user, async (ids) => {
      expect(ids).toEqual([asha.id])
      const { status, body } = await call(PATCH, `${list}/${bina.id}`, {
        body: data,
        token: bina.token,
      })
      expect(status, JSON.stringify(body)).toBe(200)
    })
  })
})

// The list of products saves it by an address of its own, which takes the same turn.
it("a count that waits for a save which doesn't end is refused in plain words", async () => {
  const address = await made("products", (letters) =>
    productCalled("Saucer", { sku: `SAUCER-${letters}-001` })
  )()
  const transactionID = (await payload.db.beginTransaction())!
  const id = Number(address.split("/")[1])
  const req = { transactionID, context }
  await payload.update({ collection: "products", id, data: { hsCode: "6911" }, req })
  try {
    const { status, body } = await call(PATCH, `${address}/count`, { body: { count: 2 }, token })
    expect([status, body.errors[0].message]).toEqual([
      409,
      "Another save of this is still at work. Wait a moment, then try again.",
    ])
  } finally {
    await payload.db.rollbackTransaction(transactionID)
  }
})

// Each refused request would keep one of the store's ten connections to the database for as long as it waits.
it("a stranger's change is refused at once, while a save of the store owner's is still at work", async () => {
  const address = await made("products", (letters) =>
    productCalled("Plate", { sku: `PLATE-${letters}-001` })
  )()
  const transactionID = (await payload.db.beginTransaction())!
  const req = { transactionID, context }
  const id = Number(address.split("/")[1])
  await payload.update({ collection: "products", id, data: { hsCode: "6911" }, req })
  await payload.updateGlobal({ slug: "footer", data: {}, req })
  try {
    const asked: [typeof POST, string, object][] = [
      [PATCH, address, { hsCode: "1" }],
      [PATCH, "products?where[hsCode][exists]=true", { hsCode: "1" }],
      [POST, "globals/footer", { columns: [] }],
    ]
    for (const [handler, route, body] of asked) {
      const before = performance.now()
      expect((await call(handler, route, { body })).status, route).toBe(403)
      // The store owner's own wait for a turn is three seconds.
      expect(performance.now() - before, route).toBeLessThan(1_000)
    }
  } finally {
    await payload.db.rollbackTransaction(transactionID)
  }
})
