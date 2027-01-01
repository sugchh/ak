import config from "@payload-config"
import { getPayload, type Payload, type RequiredDataFromCollectionSlug } from "payload"
import { beforeAll, expect, it } from "vitest"

import { readPhotographUses } from "@/lib/data/photograph-uses"

import { productCalled } from "../stack/product"
import { picture } from "../stack/uploads"

// Which photographs the store uses, and where (CAT-58): each place that can hold one, on a real store.

const context = { disableRevalidate: true }
let payload: Payload
beforeAll(async () => {
  payload = await getPayload({ config })
})

async function add(name: string) {
  const data = await picture().webp().toBuffer()
  const file = { name: `${name}.webp`, data, mimetype: "image/webp", size: data.length }
  return payload.create({ collection: "media", data: { alt: name }, file, context })
}
const usesOf = async (id: number) => (await readPhotographUses(payload)).get(id)

type PageData = Partial<RequiredDataFromCollectionSlug<"pages">>
const savePage = (title: string, data: PageData) =>
  payload.create({
    collection: "pages",
    data: {
      title,
      slug: title,
      _status: "published",
      hero: { type: "none" },
      layout: [{ blockType: "content" }],
      ...data,
    },
    context,
  })

/** One document for each place of the store that takes a photograph, by the place's path. Each gives its address. */
const PLACES: Record<string, (image: number) => Promise<string>> = {
  "products.photographs.image": async (image) => {
    const data = productCalled("A bowl", { photographs: [{ image }] })
    const { id } = await payload.create({ collection: "products", data, context })
    return `/admin/collections/products/${id}`
  },
  "products.meta.image": async (image) => {
    const data = productCalled("A tray", { meta: { image } })
    const { id } = await payload.create({ collection: "products", data, context })
    return `/admin/collections/products/${id}`
  },
  "pages.hero.photographs": async (image) => {
    const { id } = await savePage("prints", { hero: { type: "photographs", photographs: [image] } })
    return `/admin/collections/pages/${id}`
  },
  "pages.hero.media": async (image) => {
    const { id } = await savePage("opening", { hero: { type: "highImpact", media: image } })
    return `/admin/collections/pages/${id}`
  },
  "pages.layout.mediaBlock.media": async (image) => {
    const layout: PageData["layout"] = [{ blockType: "mediaBlock", media: image }]
    return `/admin/collections/pages/${(await savePage("block", { layout })).id}`
  },
  "pages.meta.image": async (image) =>
    `/admin/collections/pages/${(await savePage("shared", { meta: { image } })).id}`,
  "crafts.photographs": async (image) => {
    const data: RequiredDataFromCollectionSlug<"crafts"> = {
      title: "Kantha",
      slug: "kantha",
      skuWord: "KANTHA",
      place: "Birbhum",
      summary: "Running stitches.",
      photographs: [image],
      thread: "running_stitch",
    }
    const { id } = await payload.create({ collection: "crafts", data, context })
    return `/admin/collections/crafts/${id}`
  },
  "itemTypes.photograph": async (image) => {
    const data = {
      title: "Diary",
      slug: "diary",
      plural: "diaries",
      skuCode: "DIA",
      photograph: image,
    }
    const { id } = await payload.create({ collection: "itemTypes", data, context })
    return `/admin/collections/itemTypes/${id}`
  },
}

/** Every place of the config that takes a photograph, found by looking at all that the config holds. */
async function placesOfConfig() {
  const { collections, globals } = await config
  const places = new Set<string>()
  const look = (value: unknown, path: string, above: unknown[]) => {
    if (typeof value !== "object" || value === null || above.includes(value)) return
    const { name, slug, relationTo, fields } = value as Record<string, unknown>
    const own = typeof name === "string" ? name : fields && typeof slug === "string" ? slug : null
    const at = own ? `${path}.${own}` : path
    if ([relationTo].flat().includes("media")) places.add(at)
    for (const [key, each] of value instanceof Map ? value : Object.entries(value))
      // The same fields again, and how the form draws them.
      if (!["flattenedFields", "admin", "hooks"].includes(key as string))
        look(each, at, [...above, value])
  }
  for (const { slug, fields } of [...collections, ...globals])
    if (!slug.startsWith("payload-")) look(fields, slug, [])
  return [...places].sort()
}

// A new field that takes a photograph is counted by itself, and this says so until the list above tries it.
it("each place of the store that takes a photograph is tried here", async () => {
  expect(await placesOfConfig()).toEqual(Object.keys(PLACES).sort())
})

it.each(Object.entries(PLACES))("a photograph counts as used in %s", async (place, hold) => {
  const { id } = await add(place.replaceAll(".", "-"))
  expect(await usesOf(id), "before").toEqual([])
  const href = await hold(id)
  const kind = { products: "Product", pages: "Page", crafts: "Craft", itemTypes: "Item type" }
  const [list] = place.split(".") as [keyof typeof kind]
  expect(await usesOf(id)).toEqual([expect.objectContaining({ href, kind: kind[list] })])
})

it("counts one of a draft, of what shoppers still see beside a draft without it, and of a typed address", async () => {
  const [old, newer] = [await add("old"), await add("newer")]
  const { id } = await savePage("drafted", { hero: { type: "highImpact", media: old.id } })
  const hero = { type: "highImpact", media: newer.id } as const
  await payload.update({ collection: "pages", id, data: { hero }, draft: true, context })
  const href = `/admin/collections/pages/${id}`
  expect(await usesOf(old.id)).toEqual([{ kind: "Page", name: "drafted", href }])
  expect(await usesOf(newer.id)).toEqual([{ kind: "Page", name: "drafted", href }])

  const chart = await add("Size chart")
  const url = `/api/media/file/${encodeURIComponent(chart.filename!)}`
  const link = { type: "custom", label: "Size chart", url } as const
  await payload.updateGlobal({
    slug: "footer",
    data: { columns: [{ heading: "Help", links: [{ link }] }] },
    context,
  })
  expect(await usesOf(chart.id)).toEqual([
    { kind: "Settings", name: "Footer", href: "/admin/globals/footer" },
  ])
})
