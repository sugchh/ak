import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { GET, PATCH, POST } from "@/app/(payload)/api/[...slug]/route"

import { photograph } from "../stack/photograph.mjs"
import { lettersOf, listsFor, productCalled } from "../stack/product"
import { line, linkWith, richText } from "../stack/rich-text"
import { call } from "./call"
import { openStore } from "./owner"

// What a page and a craft need before they are published (CAT-67), and the versions of them that can be brought back
// (CAT-61), by Payload's own API, as the admin panel's Publish asks it.

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }))

let payload: Payload
let owner: Awaited<ReturnType<typeof openStore>>
/** A photograph that says what it shows, and one that says nothing. */
let named: number
let nameless: number
/** What a shopper has to see of a product beside its own facts. */
let lists: Awaited<ReturnType<typeof listsFor>>

const context = { disableRevalidate: true }
const mediaOf = async (name: string, alt: string) => {
  const data = await photograph(200)
  const file = { name, data, mimetype: "image/webp", size: data.length }
  return (await payload.create({ collection: "media", data: { alt }, file, context })).id
}
const PAGE = { title: "About the stall", slug: "about", hero: { type: "none" } }
const WORDS = { layout: [{ blockType: "content" }] }
const KANTHA = { title: "Kantha", skuWord: "KANTHA", place: "Birbhum", summary: "Stitches." }

const typed = (label: string, url: string) => ({ link: { type: "custom", label, url } })
const chosen = (label: string, relationTo: string, value: number) => ({
  link: { type: "reference", label, reference: { relationTo, value } },
})
const withButtons = (...links: object[]) => ({
  ...PAGE,
  ...WORDS,
  hero: { type: "lowImpact", links },
})
const inWords = (words: string, fields: object) => ({
  blockType: "content",
  columns: [{ size: "full", richText: richText(line(linkWith(words, fields))) }],
})

let count = 0
/** What the form says beside its fields as it is published, once it was saved as a draft. */
async function refusals(list: string, data: object) {
  const slug = `${list}-${(count += 1)}`
  const own = { ...data, slug, ...(list === "crafts" && { skuWord: `CRAFT${lettersOf(count)}` }) }
  const draft = await owner.save(`${list}?draft=true`, own)
  const publish = { ...own, _status: "published" }
  const { status, fields } = await owner.refused(PATCH, `${list}/${draft.id}`, publish)
  expect(status).toBe(400)
  expect((await call(GET, `${list}/${draft.id}`)).status).toBe(404)
  return fields
}

beforeAll(async () => {
  owner = await openStore()
  payload = owner.payload
  named = await mediaOf("bowl.webp", "A bowl")
  nameless = await mediaOf("tray.webp", " ")
  lists = await listsFor(payload)
  await owner.save("pages", { ...PAGE, ...WORDS, _status: "published" })
})

describe("no heading", () => {
  it.each([
    ["pages", { ...PAGE, ...WORDS }, "Type the title. It is the page’s heading."],
    ["crafts", KANTHA, "Type the name. It is the page’s heading."],
  ])("keeps one of %s from being published", async (list, data, says) => {
    for (const title of [null, "  "])
      expect(await refusals(list, { ...data, title })).toEqual({ title: says })
  })
})

describe("a photograph without alt text", () => {
  const SAYS = "“tray.webp” has no alt text. Open the photograph and write what it shows."

  it("keeps a page from being published, wherever it stands", async () => {
    const hero = { type: "photographs", photographs: [named, nameless] }
    const layout = [{ blockType: "mediaBlock", media: nameless }]
    expect(await refusals("pages", { ...PAGE, hero, layout, meta: { image: nameless } })).toEqual({
      "hero.photographs": SAYS,
      "layout.0.media": SAYS,
      "meta.image": SAYS,
    })
  })

  it("keeps a craft from being published", async () => {
    expect(await refusals("crafts", { ...KANTHA, photographs: [nameless] })).toEqual({
      photographs: SAYS,
    })
  })

  it("is no matter in an opening that doesn't show it", async () => {
    const hero = { type: "none", photographs: [nameless] }
    await owner.save("pages", { ...PAGE, ...WORDS, slug: "unshown", hero, _status: "published" })
  })
})

// CAT-58: its form says that each of them goes without it, and a page draws nothing in its place.
it("a photograph that is deleted keeps no page from being published", async () => {
  const gone = [await mediaOf("gone.webp", "A bowl"), await mediaOf("gone-too.webp", "A tray")]
  const more = {
    slug: "left-without",
    hero: { type: "highImpact", media: gone[0] },
    layout: [{ blockType: "mediaBlock", media: gone[1] }, ...WORDS.layout],
  }
  const { id } = await owner.save("pages", { ...PAGE, ...more, _status: "published" })
  for (const photo of gone) await payload.delete({ collection: "media", id: photo, context })
  const kept = await owner.save(`pages/${id}`, { title: "Without them", _status: "published" })
  expect(kept["layout"]).toHaveLength(2)
})

describe("a link that leads nowhere", () => {
  const nowhere = (words: string, path: string) =>
    `“${words}” leads nowhere: the store has no page at ${path}.`

  it("keeps a page from being published, as a button and in its words, typed or chosen", async () => {
    const draft = await owner.save("pages?draft=true", { ...PAGE, ...WORDS, slug: "draft" })
    await owner.save("products", productCalled("Hidden mat"))
    const toDraft = { linkType: "internal", doc: { relationTo: "pages", value: draft.id } }
    const fields = await refusals("pages", {
      ...withButtons(typed("To nothing", "/no-such-page"), chosen("To a draft", "pages", draft.id)),
      layout: [
        inWords("the draft", toDraft),
        inWords("a typed one", { linkType: "custom", url: "/Products/never-there?from=about" }),
        {
          blockType: "content",
          columns: [{ enableLink: true, ...typed("Under the words", "/shopp") }],
        },
        {
          blockType: "content",
          columns: [{ enableLink: true, ...typed("To a hidden one", "/products/hidden-mat") }],
        },
      ],
    })
    expect(fields).toEqual({
      "hero.links.0.link.url": nowhere("To nothing", "/no-such-page"),
      "hero.links.1.link.reference": "“To a draft” leads nowhere: that page isn’t published.",
      "layout.0.columns.0.richText": "“the draft” leads nowhere: that page isn’t published.",
      "layout.1.columns.0.richText": nowhere("a typed one", "/products/never-there"),
      "layout.2.columns.0.link.url": nowhere("Under the words", "/shopp"),
      // A product that the store owner finds and no shopper does.
      "layout.3.columns.0.link.url": nowhere("To a hidden one", "/products/hidden-mat"),
    })
  })

  // Payload's editor refuses a page of no number by itself, and looks at no list.
  it("keeps a page from being published where it was chosen from no list that the store has", async () => {
    for (const doc of [
      { relationTo: "nothing", value: 1 },
      { relationTo: "users", value: 1 },
    ])
      expect(
        await refusals("pages", {
          ...PAGE,
          layout: [inWords("the page", { linkType: "internal", doc })],
        }),
        JSON.stringify(doc)
      ).toEqual({
        "layout.0.columns.0.richText": "“the page” leads nowhere: that page isn’t published.",
      })
  })

  it("keeps a craft from being published, in its story", async () => {
    const story = richText(
      line(linkWith("our shop", { linkType: "custom", url: "/shopp", newTab: false }))
    )
    expect(await refusals("crafts", { ...KANTHA, story })).toEqual({
      story: nowhere("our shop", "/shopp"),
    })
  })

  it("is none that leads to a published page, a product, its old address, another site, a phone or the page itself", async () => {
    const mat = await owner.save("products", productCalled("Blue mat", lists))
    await owner.save(`products/${mat.id}`, { slug: "sky-mat" })
    const { docs } = (await call(GET, "pages?where[slug][equals]=about")).body
    const links = [
      chosen("About", "pages", docs[0].id),
      typed("The mat", "/products/sky-mat"),
      typed("Its old address", "/products/blue-mat"),
      typed("A museum", "https://museum.example.com/a"),
      typed("Write", "mailto:asha@example.com"),
      typed("Home", "/"),
      typed("A file", "/api/media/file/bowl.webp"),
    ]
    for (const [at, link] of links.entries())
      await owner.save("pages", { ...withButtons(link), slug: `fine-${at}`, _status: "published" })
    // The first page of a store may lead to itself.
    await owner.save(`pages/${docs[0].id}`, { _status: "draft" })
    const itself = withButtons(typed("Read on", "/about#more"), chosen("Here", "pages", docs[0].id))
    await owner.save(`pages/${docs[0].id}`, { ...itself, _status: "published" })
  })

  it("doesn't keep a published page from being taken out of the store", async () => {
    const shown = await owner.save("pages", {
      ...PAGE,
      ...WORDS,
      slug: "shown",
      _status: "published",
    })
    const dead = { ...withButtons(typed("Nothing", "/nothing")), slug: "shown" }
    await owner.save(`pages/${shown.id}?draft=true`, dead)
    await owner.save(`pages/${shown.id}`, { _status: "draft" })
    expect((await call(GET, `pages/${shown.id}`)).status).toBe(404)
  })
})

// CAT-61
describe("the versions", () => {
  const LISTS = [
    { list: "pages", data: () => ({ ...PAGE, ...WORDS }), field: "title" },
    { list: "crafts", data: () => KANTHA, field: "summary" },
    { list: "products", data: () => productCalled("A bowl", lists), field: "subtitle" },
  ]

  it.each(LISTS)(
    "of one of $list are the last 100, and each can be brought back",
    async ({ list, data, field }) => {
      const slug = `${list}-versions`
      const { id } = await owner.save(list, { ...data(), slug, _status: "published" })
      for (let save = 1; save <= 104; save += 1)
        await owner.save(`${list}/${id}`, { [field]: `Words ${save}`, _status: "published" })
      const versions = `${list}/versions?where[parent][equals]=${id}&sort=createdAt&limit=200`
      const { docs } = (await call(GET, versions, owner)).body
      expect(docs).toHaveLength(100)
      expect(docs[0].version[field]).toBe("Words 5")

      // As a draft first, which no shopper sees, and then as what shoppers see. Each is a new version, and the oldest goes.
      const bring = (at: number, asked: string) =>
        call(POST, `${list}/versions/${docs[at].id}${asked}`, owner)
      expect((await bring(0, "?draft=true")).status).toBe(200)
      expect((await call(GET, `${list}/${id}?draft=true`, owner)).body[field]).toBe("Words 5")
      expect((await call(GET, `${list}/${id}`)).body[field]).toBe("Words 104")
      expect((await bring(1, "")).status).toBe(200)
      expect((await call(GET, `${list}/${id}`)).body[field]).toBe("Words 6")
    },
    120_000
  )

  it("of a page that could not be published now is brought back as a draft alone", async () => {
    const mat = await owner.save("products", productCalled("Red mat", lists))
    const first = { ...withButtons(typed("The mat", "/products/red-mat")), slug: "with-mat" }
    const { id } = await owner.save("pages", { ...first, _status: "published" })
    await owner.save(`pages/${id}`, { hero: { type: "none", links: [] }, _status: "published" })
    await payload.delete({ collection: "products", id: mat.id, context })
    const { docs } = (
      await call(GET, `pages/versions?where[parent][equals]=${id}&sort=createdAt`, owner)
    ).body
    const version = `pages/versions/${docs[0].id}`
    expect((await owner.refused(POST, version)).status).toBe(400)
    expect((await call(POST, `${version}?draft=true`, owner)).status).toBe(200)
  })
})
