import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { photograph } from "../stack/photograph.mjs"
import { productCalled } from "../stack/product"
import { call } from "./call"

// What a product, a craft, an item type and a category hold (step 2, CAT-1 to CAT-6 and CAT-51), saved and read by
// Payload's own API, as the admin panel's forms save them and as anyone may read them.

// No page is drawn here, so there is none to draw again.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

const context = { disableRevalidate: true }
let payload: Payload
/** The store owner's session. */
let token: string

type Body = Record<string, unknown>
const post = (list: string, body: Body) => call(POST, list, { body, token })
/** Saves a document as the store owner, and gives it as it was kept. */
async function save(list: string, body: Body) {
  const { status, body: answer } = await post(list, body)
  expect(answer.errors, list).toBeUndefined()
  expect(status).toBe(201)
  return answer.doc as Body & { id: number; slug: string }
}
/** What the form says beside the fields that it refuses, by the field. */
async function refused(list: string, body: Body): Promise<Record<string, string>> {
  const { status, body: answer } = await post(list, body)
  expect(status).toBe(400)
  const errors: { path: string; message: string }[] = answer.errors[0].data.errors
  return Object.fromEntries(errors.map(({ path, message }) => [path, message]))
}
/** What a stranger reads at an address of the API. */
const seen = async (route: string) => (await call(GET, route)).body

const KANTHA = {
  title: "Kantha",
  skuWord: "KANTHA",
  place: "Birbhum, West Bengal",
  summary: "Embroidery in simple running stitches.",
  _status: "published",
}
const DIARY = { title: "Diary", plural: "diaries", skuCode: "DIA" }

beforeAll(async () => {
  payload = await getPayload({ config })
  const owner = { email: "owner@artisankatha.test", password: "not-for-production" }
  await payload.create({ collection: "users", data: owner })
  token = (await call(POST, "users/login", { body: owner })).body.token
})

const mediaOf = async (alt: string) => {
  const data = await photograph(200)
  const file = { name: "photograph.webp", data, mimetype: "image/webp", size: data.length }
  return (await payload.create({ collection: "media", data: { alt }, file, context })).id
}

// CAT-1
it("a product holds everything that its page, its parcel and its invoice need", async () => {
  const [craft, itemType, category, textile, paper, method] = [
    await save("crafts", KANTHA),
    await save("itemTypes", DIARY),
    await save("categories", { title: "Home and living" }),
    await save("materials", { title: "Textile" }),
    await save("materials", { title: "Paper" }),
    await save("makingMethods", { title: "Hand embroidered", claims: ["hand_embroidered"] }),
  ]
  const [front, back] = [await mediaOf("The front"), await mediaOf("The back")]
  const facts = {
    title: "Sky Blue Floral Diary",
    subtitle: "Flowers over running stitches",
    description: "A vivid sky-blue diary cover.\n\nA small tab fastener closes it.",
    district: "Birbhum",
    state: "in-wb",
    sizes: [
      { measure: "length", centimetres: 21 },
      { measure: "width", centimetres: 15.5, of: "cover" },
    ],
    otherFacts: [{ name: "Closure", value: "A tab" }],
    included: [{ quantity: 1, item: "diary", note: "with its box" }],
    notIncluded: ["pencils", "vase"],
    care: "Keep the paper and cover dry.",
    stockNature: "small_batch",
    inventory: 3,
    sku: "KANTHA-DIA-001",
    arrivedOn: "2026-12-21T00:00:00.000Z",
    priceInINR: 75000,
    gstClass: "flat_18",
    hsCode: "4820",
    parcel: { grams: 450, length: 26, width: 20, height: 5 },
  }
  const saved = await save("products", {
    ...facts,
    photographs: [{ image: front }, { image: back, shows: "reverse" }],
    craft: craft.id,
    itemType: itemType.id,
    category: category.id,
    materials: [textile.id, paper.id],
    makingMethod: method.id,
    _status: "published",
  })

  const { body: read } = await call(GET, `products/${saved.id}?depth=1`, { token })
  expect(read).toMatchObject(facts)
  // What the invoice and the courier need, no shopper reads, nor learns by asking for it.
  const shopper = { email: "shopper@example.test", password: "not-for-production" }
  await payload.create({ collection: "users", data: shopper })
  const signedIn = (await call(POST, "users/login", { body: shopper })).body.token
  for (const who of [undefined, signedIn]) {
    const { body } = await call(GET, `products/${saved.id}?depth=1`, { token: who })
    expect(body).toMatchObject({ title: facts.title, priceInINR: facts.priceInINR })
    for (const unread of ["gstClass", "hsCode", "parcel"]) expect(body).not.toHaveProperty(unread)
    for (const asked of ["gstClass", "hsCode", "parcel.grams"])
      expect(
        (await call(GET, `products?where[${asked}][exists]=true`, { token: who })).status
      ).toBe(400)
  }
  expect(read.slug).toBe("sky-blue-floral-diary")
  // In the order that the store owner gave them.
  expect(read.photographs).toMatchObject([
    { image: { id: front, alt: "The front" } },
    { image: { id: back, alt: "The back" }, shows: "reverse" },
  ])
  const names = ({ title }: { title: string }) => title
  expect([read.craft, read.itemType, read.category, read.makingMethod].map(names)).toEqual([
    "Kantha",
    "Diary",
    "Home and living",
    "Hand embroidered",
  ])
  expect(read.materials.map(names)).toEqual(["Textile", "Paper"])
})

// CAT-10 says what is missing, so no save may ask for it. CAT-7 keeps the product from shoppers until then.
it("a product is saved with its title alone, and what it lacks is missing and no error", async () => {
  const { id } = await save("products", { title: "A bowl", _status: "published" })
  const { body } = await call(GET, `products/${id}`, { token })
  expect(body).toMatchObject({ title: "A bowl", slug: "a-bowl", _status: "published" })
  expect((await call(GET, `products/${id}`)).status).toBe(404)
})

// CAT-3
describe("a stock nature", () => {
  it("is one of a kind, a small batch, an assorted design or made to order, and nothing else", async () => {
    for (const stockNature of ["one_of_a_kind", "small_batch", "assorted", "made_to_order"])
      await save("products", { title: stockNature, stockNature })
    expect(
      await refused("products", { title: "Rare", stockNature: "rare", _status: "published" })
    ).toHaveProperty("stockNature")
  })

  it("keeps the note of an assorted design, and the days that a product made to order takes", async () => {
    const fan = { title: "Fan", stockNature: "assorted", assortedNote: "We choose the design." }
    const bedspread = {
      title: "Bedspread",
      stockNature: "made_to_order",
      daysToMake: { from: 21, to: 28 },
    }
    expect(await save("products", fan)).toMatchObject(fan)
    expect(await save("products", bedspread)).toMatchObject(bedspread)
  })
})

// CAT-2
describe("the lists that a product is chosen from", () => {
  it("a craft holds its names, its spellings, its place, its words, its photographs and its thread", async () => {
    const photographs = [
      await mediaOf("A needle"),
      await mediaOf("A quilt"),
      await mediaOf("A hand"),
    ]
    const thread = {
      title: "Thread and bead jewellery",
      spellings: ["Thread jewellery", "Beadwork"],
      skuWord: "THREAD",
      pieces: "thread and bead jewellery",
      place: "Bankura, West Bengal",
      summary: "Bangles, necklaces and sets wound in thread.",
      sources: [
        {
          title: "Handicrafts",
          publisher: "Bankura District Administration",
          url: "https://bankura.gov.in/handicrafts/",
          readOn: "2027-01-01T00:00:00.000Z",
        },
      ],
      photographs,
      thread: "beaded_cord",
      _status: "published",
    }
    const { id } = await save("crafts", thread)
    const read = await seen(`crafts/${id}?depth=0`)
    expect(read).toMatchObject(thread)
    expect(read.slug).toBe("thread-and-bead-jewellery")
    expect(
      await refused("crafts", { ...thread, photographs: [...photographs, photographs[0]] })
    ).toHaveProperty("photographs")
  })

  it("the words for a craft's pieces start from its name, follow it, and stay once they are typed over", async () => {
    const dokra = await save("crafts", { ...KANTHA, title: "Dokra", skuWord: "DOKRA" })
    expect([dokra["pieces"], dokra["thread"]]).toEqual(["Dokra pieces", "running_stitch"])
    const change = async (body: Body) =>
      (await call(PATCH, `crafts/${dokra.id}`, { body, token })).body.doc.pieces
    expect(await change({ title: "Dhokra" })).toBe("Dhokra pieces")
    expect(await change({ pieces: "cast metal" })).toBe("cast metal")
    expect(await change({ title: "Dokra" })).toBe("cast metal")
    expect(await change({ pieces: "" })).toBe("Dokra pieces")
  })

  it("the word that a craft's SKUs start with is 3 to 10 letters, kept in capitals", async () => {
    const craft = (skuWord: string) => ({ ...KANTHA, title: `Craft ${skuWord}`, skuWord })
    expect(await save("crafts", craft("patt"))).toMatchObject({ skuWord: "PATT" })
    for (const wrong of ["KA", "CHHAUMASKMAKING", "CHHAU-1", "CH HAU"])
      expect(await refused("crafts", craft(wrong)), wrong).toEqual({
        skuWord: "Type 3 to 10 letters, such as KANTHA.",
      })
  })

  it("an item type holds its name, its plural, its code, its everyday names and a photograph", async () => {
    const saree = {
      title: "Saree",
      plural: "sarees",
      skuCode: "SAR",
      everydayNames: ["sari", "saadi"],
      photograph: await mediaOf("A saree"),
    }
    const { id, slug } = await save("itemTypes", saree)
    expect(slug).toBe("saree")
    expect(await seen(`itemTypes/${id}?depth=0`)).toMatchObject(saree)
    expect(await save("itemTypes", { ...DIARY, title: "Mat", skuCode: "mat" })).toMatchObject({
      skuCode: "MAT",
    })
    for (const wrong of ["SA", "SARE", "S4R"])
      expect(await refused("itemTypes", { ...saree, title: wrong, skuCode: wrong }), wrong).toEqual(
        {
          skuCode: "Type three letters, such as SAR.",
        }
      )
  })

  // CAT-54
  it("a material and a making method back the words of their own names, or are refused", async () => {
    const says = "Tick what backs “Hand painted” in the name, or use other words there."
    const method = { title: "Hand painted and gilded" }
    expect(await refused("makingMethods", method)).toEqual({ claims: says })
    await save("makingMethods", { ...method, claims: ["hand_painted"] })
    // Nothing can back this one, so nothing can be ticked for it.
    expect(await refused("materials", { title: "Antique brass", claims: ["brass"] })).toEqual({
      claims: "Tick what backs “Antique” in the name, or use other words there.",
    })
    await save("materials", { title: "Silk and cotton", claims: ["silk", "cotton"] })
    await save("materials", { title: "Textile" })
  })

  it("a category holds its name and its address", async () => {
    const { id } = await save("categories", { title: "Jewellery" })
    expect(await seen(`categories/${id}`)).toMatchObject({ title: "Jewellery", slug: "jewellery" })
  })
})

// CAT-4, CAT-5 and CAT-51
describe("a price", () => {
  const bowl = { title: "A bowl for sale", _status: "published" }

  it("is refused below ₹0, with more than two decimals and above ₹10,00,000, for a product and an option alike", async () => {
    const size = await save("variantTypes", { name: "size", label: "Size" })
    const large = await save("variantOptions", { label: "Large", value: "l", variantType: size.id })
    const product = await save("products", {
      ...bowl,
      enableVariants: true,
      variantTypes: [size.id],
    })
    const option = { product: product.id, options: [large.id], _status: "published" }
    const wrong: [unknown, string][] = [
      [-100, "An amount can’t be less than ₹0."],
      [149999.9, "An amount has two decimals at most, such as 1,499.50."],
      [10_00_000_01, "An amount can’t be more than ₹10,00,000."],
      ["about 500", "Type an amount in rupees, such as 1,499."],
    ]
    for (const [priceInINR, message] of wrong) {
      expect(await refused("products", { ...bowl, priceInINR })).toEqual({ priceInINR: message })
      expect(await refused("variants", { ...option, priceInINR })).toEqual({ priceInINR: message })
    }
    expect(await save("variants", { ...option, priceInINR: 10_00_000_00 })).toMatchObject({
      priceInINR: 10_00_000_00,
    })
    // Refused as it is published too, whatever the draft holds.
    const draft = await call(POST, "products?draft=true", {
      body: { title: "A draft", priceInINR: -100 },
      token,
    })
    const publish = { body: { _status: "published" }, token }
    expect((await call(PATCH, `products/${draft.body.doc.id}`, publish)).status).toBe(400)
  })

  it("is what a cart adds up, in rupees, and no cart takes another currency", async () => {
    const product = await payload.create({
      collection: "products",
      data: productCalled("A tray", { priceInINR: 491263 }),
      context,
    })
    const cart = (more: Body) =>
      call(POST, "carts", { body: { items: [{ product: product.id, quantity: 2 }], ...more } })
    expect((await cart({})).body.doc).toMatchObject({ currency: "INR", subtotal: 982526 })
    expect((await cart({ currency: "USD" })).status).toBe(400)
  })
})
