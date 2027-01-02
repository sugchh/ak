import config from "@payload-config"
import { getPayload, type Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { FOOTER_START } from "@/globals/Footer"
import { readFrame } from "@/lib/data/frame"
import type { ItemType, Page, Product } from "@/payload-types"

import { photograph } from "../stack/photograph.mjs"
import { lettersOf, listsFor, optionOf, productCalled } from "../stack/product"
import { line, linkTo, richText, say } from "../stack/rich-text"

// The links and the words of the store's frame, as the store owner edits them in the Header, Footer and
// Business details settings, and as a page reads them.

// A link shows only while its page exists, and most pages come with a later step. So these cases read the frame as it
// will be with them: own-pages.test.ts holds the real lists to the files of src/app.
vi.mock("@/lib/own-pages", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/own-pages")>()),
  OWN_PAGES: new Set([
    "/",
    "/account",
    "/admin",
    "/crafts/kantha",
    "/find-order",
    "/login",
    "/shop",
  ]),
  WRITTEN_PAGES: new Set(["/about", "/care", "/help", "/our-story"]),
}))

const context = { disableRevalidate: true }
let payload: Payload
/** What a product needs before a shopper sees it, beside its own fields. */
let lists: Awaited<ReturnType<typeof listsFor>>

const typed = (label: string, url: string) => ({ link: { type: "custom" as const, label, url } })
type Lists = "pages" | "crafts" | "itemTypes"
const to = (label: string, relationTo: Lists, value: number) => ({
  link: { type: "reference" as const, label, reference: { relationTo, value } },
})
const save = (links: (ReturnType<typeof typed> | ReturnType<typeof to>)[]) =>
  payload.updateGlobal({ slug: "header", data: { links }, context })
/** A page of the kind that the store owner writes. */
const page = (title: string, _status: "published" | "draft") =>
  payload.create({
    collection: "pages",
    data: {
      title,
      slug: title.toLowerCase().replaceAll(" ", "-"),
      _status,
      hero: { type: "none" },
      layout: [{ blockType: "content" }],
    },
    context,
  })

let given = 0
/** A number that nothing else here has. */
const next = () => (given += 1)
/** An item type, with a code of its own. */
const itemType = (title: string) => {
  const slug = title.toLowerCase().replaceAll(" ", "-")
  return payload.create({
    collection: "itemTypes",
    data: { title, slug, plural: `${title.toLowerCase()}s`, skuCode: lettersOf(next()) },
    context,
  })
}
/** A SKU for something of this item type. */
const skuOf = ({ skuCode }: ItemType) => `STALL-${skuCode}-${String(next()).padStart(3, "0")}`
/** A product of an item type, published and with one left, unless the case says otherwise. */
const productOf = (type: ItemType, more: Partial<Product> = {}) => {
  const own = { inventory: 1, itemType: type.id, sku: skuOf(type) }
  return payload.create({
    collection: "products",
    data: productCalled(`Product ${next()}`, { ...lists, ...own, ...more }),
    context,
  })
}

describe("the settings of the store's frame", () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    lists = await listsFor(payload)
  })

  // The first case, before anyone has saved a setting.
  it("start a new store with All pieces first in the header and in the menu, and the bar's two sentences", async () => {
    const { announcement, header, menu, menuHelp } = await readFrame()
    const allPieces = { label: "All pieces", href: { pathname: "/shop" } }
    expect(header).toEqual([allPieces])
    expect(menu).toEqual([allPieces])
    expect(menuHelp).toEqual([])
    expect(announcement).toEqual([
      "Cash on delivery on orders up to ₹5,000",
      "Free delivery from ₹1,500",
    ])
  })

  it("lead a link to a page, to an item type and to an address typed by hand", async () => {
    const care = await page("Care", "published")
    const fan = await itemType("Hand fan")
    await productOf(fan)
    await save([
      typed("All pieces", "/shop"),
      to("Care", "pages", care.id),
      to("Hand fans", "itemTypes", fan.id),
      typed("Gifts", "/shop?type=diary&type=saree&price=under-1000#cards"),
      typed("A museum", "https://museum.example.com/a?b=c"),
      typed("Write to us", "mailto:asha@example.com"),
      // The store answers a path with a slash at its end at the one without.
      typed("Pasted", "/care/"),
      typed("Home", "/"),
    ])

    const { header } = await readFrame()
    expect(header).toEqual([
      { label: "All pieces", href: { pathname: "/shop" } },
      { label: "Care", href: { pathname: "/care" } },
      { label: "Hand fans", href: { pathname: "/shop", query: { type: "hand-fan" } } },
      {
        label: "Gifts",
        href: {
          pathname: "/shop",
          query: { type: ["diary", "saree"], price: "under-1000" },
          hash: "cards",
        },
      },
      { label: "A museum", href: "https://museum.example.com/a?b=c" },
      { label: "Write to us", href: "mailto:asha@example.com" },
      { label: "Pasted", href: { pathname: "/care" } },
      { label: "Home", href: { pathname: "/" } },
    ])
  })

  // FRM-9. Every page's name is in small letters, and a file keeps the name that it was uploaded with.
  it("keep the capital letters of a file's name, and lead to a page in small letters", async () => {
    await save([
      typed("The size chart", "/api/media/file/Size-Chart.webp"),
      typed("All pieces", "/Shop"),
    ])
    expect((await readFrame()).header).toEqual([
      { label: "The size chart", href: { pathname: "/api/media/file/Size-Chart.webp" } },
      { label: "All pieces", href: { pathname: "/shop" } },
    ])
  })

  it("show a link only while its page exists, whether it was chosen or typed", async () => {
    const story = await page("Our story", "draft")
    const bangle = await itemType("Bangle")
    const pair = await productOf(bangle)
    await save([
      to("Chosen", "pages", story.id),
      typed("Typed", "/our-story"),
      typed("Typed, to a part of it", "/our-story?from=menu#start"),
      to("Bangles", "itemTypes", bangle.id),
      typed("Not built yet", "/policies/terms"),
      typed("Never was", "/no-such-page"),
      typed("Deeper than any page", "/shop/sarees/red"),
      typed("A photograph", "/api/media/file/saree.webp"),
      typed("All pieces", "/shop"),
    ])
    const labels = async () => (await readFrame()).header.map(({ label }) => label)
    expect(await labels()).toEqual(["Bangles", "A photograph", "All pieces"])

    const update = { collection: "pages" as const, id: story.id, context }
    await payload.update({ ...update, data: { _status: "published" } })
    // No item type goes while a product has it (CAT-30).
    await payload.delete({ collection: "products", id: pair.id, context })
    await payload.delete({ collection: "itemTypes", id: bangle.id, context })
    const shown = ["Chosen", "Typed", "Typed, to a part of it", "A photograph", "All pieces"]
    expect(await labels()).toEqual(shown)

    // A draft over a published page changes nothing of what a visitor sees.
    await payload.update({ ...update, data: { slug: "their-story" }, draft: true })
    expect(await labels()).toEqual(shown)

    await payload.delete({ collection: "pages", id: story.id, context })
    expect(await labels()).toEqual(["A photograph", "All pieces"])
  })

  // FRM-3
  it("show a link to an item type only while a product of it can be bought", async () => {
    const saree = await itemType("Saree")
    await save([to("Sarees", "itemTypes", saree.id)])
    const isShown = async () => (await readFrame()).header.length === 1
    expect(await isShown(), "with no product").toBe(false)

    const red = await productOf(saree, { _status: "draft" })
    expect(await isShown(), "with a draft").toBe(false)
    const update = { collection: "products" as const, id: red.id, context }
    await payload.update({ ...update, data: { _status: "published" } })
    expect(await isShown(), "with one published").toBe(true)
    await payload.update({ ...update, data: { inventory: 0 }, draft: true })
    expect(await isShown(), "with a draft over it").toBe(true)
    await payload.update({ ...update, data: { inventory: 0, _status: "published" } })
    expect(await isShown(), "with that one sold").toBe(false)

    const another = await productOf(saree)
    expect(await isShown(), "with another").toBe(true)
    // CAT-7: published, with one left, and kept from shoppers all the same.
    await payload.update({
      collection: "products",
      id: another.id,
      data: { hsCode: null },
      context,
    })
    expect(await isShown(), "with the other hidden").toBe(false)
    await payload.update({
      collection: "products",
      id: another.id,
      data: { hsCode: "4419" },
      context,
    })
    expect(await isShown(), "with the other whole again").toBe(true)
    const deletedAt = new Date().toISOString()
    await payload.update({ collection: "products", id: another.id, data: { deletedAt }, context })
    expect(await isShown(), "with the other in the trash").toBe(false)
  })

  // FRM-1 and FRM-3
  it("show a link to a craft and to an item type only while a product of it can be bought", async () => {
    const craft = { title: "Kantha", slug: "kantha", skuWord: "KANTHA" }
    const place = { place: "Birbhum, West Bengal", summary: "Running stitches." }
    const kantha = await payload.create({
      collection: "crafts",
      data: { ...craft, ...place, thread: "running_stitch", _status: "published" },
      context,
    })
    const diary = await payload.create({
      collection: "itemTypes",
      data: { title: "Diary", slug: "diary", plural: "diaries", skuCode: "DIA" },
      context,
    })
    await save([to("Kantha", "crafts", kantha.id), to("Diaries", "itemTypes", diary.id)])
    expect((await readFrame()).header, "with no product").toEqual([])

    const data = productCalled("A diary", {
      ...lists,
      craft: kantha.id,
      itemType: diary.id,
      sku: "KANTHA-DIA-001",
      inventory: 1,
    })
    const product = await payload.create({ collection: "products", data, context })
    expect((await readFrame()).header, "with one").toEqual([
      { label: "Kantha", href: { pathname: "/crafts/kantha" } },
      { label: "Diaries", href: { pathname: "/shop", query: { type: "diary" } } },
    ])
    const hide = { collection: "crafts" as const, id: kantha.id, context }
    await payload.update({ ...hide, data: { _status: "draft" } })
    // No shopper sees the product then, so the item type has nothing for sale either.
    expect((await readFrame()).header, "with its craft a draft").toEqual([])
    await payload.update({ ...hide, data: { _status: "published" } })
    expect((await readFrame()).header, "and published again").toHaveLength(2)
    const sold = { collection: "products" as const, id: product.id, data: { inventory: 0 } }
    await payload.update({ ...sold, context })
    expect((await readFrame()).header, "with that one sold").toEqual([])
  })

  it("show a link that was typed to a product's page while a visitor can open it", async () => {
    await save([
      typed("The vase", "/products/a-vase"),
      typed("No such product", "/products/a-vas"),
      typed("Deeper than any page", "/products/a-vase/reviews"),
    ])
    const labels = async () => (await readFrame()).header.map(({ label }) => label)
    const data = productCalled("A vase", { ...lists, inventory: 0, _status: "draft" })
    const { id } = await payload.create({ collection: "products", data, context })
    expect(await labels(), "with a draft").toEqual([])
    // A sold one keeps its page.
    await payload.update({
      collection: "products",
      id,
      data: { _status: "published" },
      context,
    })
    expect(await labels(), "once it is published").toEqual(["The vase"])
  })

  it("count a product with options as one that can be bought while one of them can", async () => {
    const cover = await itemType("Cushion cover")
    await save([to("Cushion covers", "itemTypes", cover.id)])
    const isShown = async () => (await readFrame()).header.length === 1
    const size = await payload.create({
      collection: "variantTypes",
      data: { name: "size", label: "Size" },
      context,
    })
    // The stock that it had before it got its options is still in its own field.
    const cushion = await productOf(cover, {
      enableVariants: true,
      variantTypes: [size.id],
      inventory: 5,
    })
    expect(await isShown(), "with no option").toBe(false)

    const sell = async (label: string, inventory: number, _status: "draft" | "published") => {
      const { id } = await payload.create({
        collection: "variantOptions",
        data: { label, value: label.toLowerCase(), variantType: size.id },
        context,
      })
      const data = optionOf(cushion.id, [id], { inventory, _status, sku: skuOf(cover) })
      return payload.create({ collection: "variants", data, context })
    }
    const small = await sell("Small", 0, "published")
    await sell("Large", 5, "draft")
    expect(await isShown(), "with a sold option, and a draft of one in stock").toBe(false)
    const update = { collection: "variants" as const, id: small.id, context }
    await payload.update({ ...update, data: { inventory: 1 } })
    expect(await isShown(), "with an option in stock").toBe(true)
    await payload.update({ ...update, data: { deletedAt: new Date().toISOString() } })
    expect(await isShown(), "with that option in the trash").toBe(false)
  })

  it("tell the frame which of its own links have a page", async () => {
    expect((await readFrame()).ownLinks).toEqual(["/login", "/account"])
    const help = await page("Help", "published")
    expect((await readFrame()).ownLinks).toEqual(["/login", "/account", "/help"])
    await payload.delete({ collection: "pages", id: help.id, context })
  })

  it("hold no sentence once each is taken out, so no bar shows", async () => {
    await payload.updateGlobal({ slug: "header", data: { announcement: [], links: [] }, context })
    expect((await readFrame()).announcement).toEqual([])
  })

  // FRM-60. The address stays as it was typed.
  it("read the owner's straight quotes as curly ones, in a label, a sentence and a heading", async () => {
    await payload.updateGlobal({
      slug: "header",
      data: {
        announcement: [{ sentence: "We're at the fair" }],
        links: [typed('The "Kantha" fair', "https://example.com/it's-here")],
      },
      context,
    })
    await payload.updateGlobal({
      slug: "footer",
      data: { columns: [{ heading: "What's on", links: [typed("Shop", "/shop")] }] },
      context,
    })
    const { announcement, header, footer } = await readFrame()
    expect(announcement).toEqual(["We’re at the fair"])
    expect(header).toEqual([{ label: "The “Kantha” fair", href: "https://example.com/it's-here" }])
    expect(footer.map(({ heading }) => heading)).toEqual(["What’s on"])
    // As a new store starts again, for the cases below.
    await payload.updateGlobal({ slug: "footer", data: { columns: FOOTER_START.columns }, context })
  })

  it("give each help link in the menu its icon, the question mark when none is chosen", async () => {
    const helpLinks = [
      { ...typed("Where's my order?", "/find-order"), icon: "order" as const },
      { ...typed("Sign in", "/login"), icon: "help" as const },
    ]
    await payload.updateGlobal({ slug: "header", data: { helpLinks, links: [] }, context })
    expect((await readFrame()).menuHelp).toEqual([
      // FRM-60: typed with a straight apostrophe, and read with a curly one.
      { label: "Where’s my order?", href: { pathname: "/find-order" }, icon: "order" },
      { label: "Sign in", href: { pathname: "/login" }, icon: "help" },
    ])
  })

  it("start a new store with the real words, and show nothing for one that is taken out", async () => {
    // Nobody has saved these two settings yet.
    const { footer, legal, business } = await readFrame()
    expect(footer).toEqual([])
    expect(legal).toEqual([])
    expect(business).toEqual({
      projectOf: "Nanritam",
      legalName: "SPECTRA",
      gstin: "19ACZFS8610F1ZG",
      blurb:
        "ArtisanKatha is a project of Nanritam. It helps artisans from different regions of India earn a decent livelihood by selling their crafts.",
      supportHours: "8 am to 8 pm IST, every day",
      whatsApp: "+917477793196",
    })

    await page("About", "published")
    const about = { label: "About the stall", href: { pathname: "/about" } }
    expect((await readFrame()).footer).toEqual([{ heading: "The stall", links: [about] }])

    const typed = { blurb: "The makers' own stall", legalName: 'Asha & "Sons"', whatsApp: null }
    await payload.updateGlobal({ slug: "business", data: typed, context })
    expect((await readFrame()).business).toMatchObject({
      blurb: "The makers’ own stall",
      legalName: "Asha & “Sons”",
    })
    const data = { blurb: "", gstin: null, legalName: "SPECTRA" }
    await payload.updateGlobal({ slug: "business", data, context })
    const emptied = await readFrame()
    expect(emptied.business).toMatchObject({ blurb: null, gstin: null, legalName: "SPECTRA" })
  })

  // CAT-59
  it("say the footer's goodbye and its last sentence as they are written, and nothing once they are emptied", async () => {
    expect(await readFrame()).toMatchObject({
      signOff: "Phir milenge!",
      lastSentence: "Prices in rupees.",
    })
    const save = (signOff: string, lastSentence: string) =>
      payload.updateGlobal({ slug: "footer", data: { signOff, lastSentence }, context })
    await save("Aate rahiye!", "Prices hold till Sunday's end.")
    expect(await readFrame()).toMatchObject({
      signOff: "Aate rahiye!",
      lastSentence: "Prices hold till Sunday’s end.",
    })
    await save("", " ")
    expect(await readFrame()).toMatchObject({ signOff: null, lastSentence: null })
  })
})

it("the WhatsApp number is one that a chat opens with, or none", async () => {
  const saveNumber = (whatsApp: string) =>
    payload.updateGlobal({ slug: "business", data: { whatsApp }, context })
  for (const wrong of ["98765 43210", "+91 98765", "ask Asha"]) {
    await expect(saveNumber(wrong), wrong).rejects.toThrow("WhatsApp number")
  }
  await saveNumber("+91 98765-43210")
  expect((await readFrame()).business.whatsApp).toBe("+91 98765-43210")
  await saveNumber("")
  expect((await readFrame()).business.whatsApp).toBeNull()
})

// Where the store owner types a link: a setting, a page's own links, and the words of a page.
describe("an address typed by hand", () => {
  const inWords = (url: string) => richText(line(linkTo("a link", url)))
  const pageWith = (hero: { links?: ReturnType<typeof typed>[]; richText?: object }) =>
    payload.create({
      collection: "pages",
      data: {
        title: "Links",
        slug: "links",
        _status: "published",
        hero: { type: "lowImpact", ...hero } as Page["hero"],
        layout: [{ blockType: "content" }],
      },
      context,
    })
  const ways: [string, (url: string) => Promise<unknown>][] = [
    ["in a setting", (url) => save([typed("A link", url)])],
    ["on a page", (url) => pageWith({ links: [typed("A link", url)] })],
    ["in the words of a page", (url) => pageWith({ richText: inWords(url) })],
  ]

  it.each(ways)(
    "is refused %s when it is no path of this store and no safe address",
    async (_, type) => {
      for (const url of [
        "javascript:alert(1)",
        "//example.com",
        "example.com",
        "ftp://example.com",
      ]) {
        await expect(type(url), url).rejects.toThrow(/invalid/)
      }
      for (const url of [
        "/shop",
        "https://example.com",
        "mailto:asha@example.com",
        "tel:+911234567890",
      ]) {
        await expect(type(url), url).resolves.toBeDefined()
        await payload.delete({ collection: "pages", where: { slug: { equals: "links" } }, context })
      }
    }
  )

  it("says what it may be, where it was typed", async () => {
    await expect(save([typed("A link", "javascript:alert(1)")])).rejects.toMatchObject({
      data: { errors: [{ message: expect.stringContaining("Type a path of this store") }] },
    })
    await expect(save([typed("A link", "")])).rejects.toThrow(/invalid/)
  })
})

// A page takes the blocks that the store's design draws, and there is no other.
describe("a page's blocks", () => {
  const aboutWith = async (more: Partial<Page>) => {
    await payload.delete({ collection: "pages", where: { slug: { equals: "about" } }, context })
    return payload.create({
      collection: "pages",
      data: {
        title: "Blocks",
        slug: "about",
        _status: "published",
        hero: { type: "none" },
        layout: [{ blockType: "content" }],
        ...more,
      },
      context,
    })
  }

  it("are the store's own, as its opening with photographs is", async () => {
    const words = richText(line(say("A project of Nanritam.")))
    const own: Page["layout"] = [
      { blockType: "band", heading: "Who runs the stall", richText: words },
      { blockType: "statements", heading: "How the stall works", statements: [] },
      { blockType: "cta" },
    ]
    const hero = { type: "photographs", greeting: "Namaskar!" } as const
    const { layout, hero: saved } = await aboutWith({ hero, layout: own })
    expect(saved).toMatchObject(hero)
    expect(layout.map(({ blockType }) => blockType)).toEqual(["band", "statements", "cta"])
  })

  it("leave no room for a seventh photograph beside the words", async () => {
    const data = await photograph(28)
    const file = { name: "print.webp", data, mimetype: "image/webp", size: data.length }
    const { id } = await payload.create({ collection: "media", data: { alt: "A print" }, file })
    const beside = (count: number) =>
      aboutWith({ hero: { type: "photographs", photographs: Array(count).fill(id) } })
    await expect(beside(7)).rejects.toThrow(/Photographs/)
    await expect(beside(6)).resolves.toBeDefined()
  })
})
