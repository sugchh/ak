// @vitest-environment node
import configPromise from "@payload-config"
import type { Field, SanitizedCollectionConfig, SanitizedGlobalConfig } from "payload"
import { describe, expect, it } from "vitest"

import { recordedFieldsOf } from "@/plugins/recordChanges"

// The rules of step 2 that hold for every list and setting of the admin panel. Each case reads the config, so a list,
// a setting, a field or a block that a later ticket brings fails here until it keeps the rule, or says why it needn't.

const { collections, globals } = await configPromise
type Kept = SanitizedCollectionConfig | SanitizedGlobalConfig
const ours = ({ slug }: { slug: string }) => !slug.startsWith("payload-")
const all: Kept[] = [...collections, ...globals].filter(ours)
const slugs = (kept: readonly { slug: string }[]) => kept.map(({ slug }) => slug).sort()

/** A field, where it stands, and what the form says under it or under the list that it is a row of. */
type Found = Readonly<{ path: string; field: Field; says: string }>
const saysOf = (field: Field) => {
  const description = field.admin && "description" in field.admin && field.admin.description
  return typeof description === "string" ? description : ""
}
function fieldsIn(fields: Field[], over: string, above = ""): Found[] {
  return fields.flatMap((field): Found[] => {
    if (field.type === "tabs")
      return field.tabs.flatMap((tab) =>
        fieldsIn(tab.fields, "name" in tab && tab.name ? `${over}.${tab.name}` : over, above)
      )
    const path = "name" in field && field.name ? `${over}.${field.name}` : over
    const says = saysOf(field)
    const found = { path, field, says: says || above }
    const below = `${above} ${says}`.trim()
    if (field.type === "blocks")
      return [
        found,
        ...field.blocks.flatMap((block) => fieldsIn(block.fields, `${path}.${block.slug}`, below)),
      ]
    return "fields" in field ? [found, ...fieldsIn(field.fields, path, below)] : [found]
  })
}
const fieldsOf = (kept: Kept) => fieldsIn(kept.fields, kept.slug)

describe("CAT-22 and CAT-50: a save from an old tab is refused", () => {
  const hookNames = ({ hooks }: Kept, event: "beforeOperation" | "beforeValidate") =>
    (hooks[event] as { name: string }[]).map(({ name }) => name)

  it("in every list and setting, one save at a time", () => {
    for (const kept of all) {
      expect(hookNames(kept, "beforeValidate").join(), kept.slug).toMatch(/refuseOldForm/)
      expect(hookNames(kept, "beforeOperation").join(), kept.slug).toMatch(/waitForTurn/)
    }
  })

  it("by what the admin panel says with each save of a form", async () => {
    const { admin } = await configPromise
    expect(admin.components.providers).toContain("@/components/admin/panel-guard#PanelGuard")
  })
})

describe("CAT-30: what products use can't be deleted", () => {
  const KEPT_OTHERWISE = {
    media: "a photograph goes from each product that shows it (#11)",
    variants: "the options of the product itself",
    variantOptions: "the shop plugin's, until ticket #16 draws the choice of an option",
    variantTypes: "the shop plugin's, until ticket #16 draws the choice of an option",
  }
  it("in each list that a product is chosen from", () => {
    const products = collections.find(({ slug }) => slug === "products")!
    const named = fieldsOf(products).flatMap(({ field }) =>
      field.type === "relationship" || field.type === "upload" ? [field.relationTo].flat() : []
    )
    const used = [...new Set<string>(named)].filter((slug) => !(slug in KEPT_OTHERWISE)).sort()
    expect(used).toEqual(["categories", "crafts", "itemTypes", "makingMethods", "materials"])
    for (const { slug, hooks } of collections.filter(({ slug }) => used.includes(slug)))
      expect(hooks.beforeDelete, slug).toHaveLength(1)
  })
})

describe("CAT-49: who changed a price, a count or a Business detail", () => {
  /** The settings that hold none of these. */
  const HOLDS_NONE = {
    header: "links and the announcement bar",
    footer: "links",
  }
  const recorded = Object.fromEntries(
    all.flatMap(({ slug }) => {
      const paths = recordedFieldsOf({ collections, globals } as never, slug)
      return paths.length > 0 ? [[slug, paths]] : []
    })
  )

  it("is recorded for each of them, and shown under it", () => {
    expect(recorded).toEqual({
      products: ["inventory", "priceInINR"],
      variants: ["inventory", "priceInINR"],
      business: ["projectOf", "legalName", "gstin", "blurb", "supportHours", "whatsApp"],
    })
    for (const [slug, paths] of Object.entries(recorded)) {
      const fields = fieldsOf(all.find((kept) => kept.slug === slug)!)
      for (const path of paths) {
        const { field } = fields.find((found) => found.path === `${slug}.${path}`)!
        expect(JSON.stringify(field.admin), `${slug}.${path}`).toContain("last-change")
      }
    }
  })

  it("is asked of each setting, or why not", () => {
    expect(slugs(globals)).toEqual([...Object.keys(HOLDS_NONE), "business"].sort())
  })
})

describe("CAT-61: how each list saves, and the versions that can be brought back", () => {
  const savesItself = ["crafts", "pages"]
  const savesOnPress = ["products", "variants"]
  /** Those with an address of their own and no drafts. */
  const LIVE = {
    categories: "a name and an address, live as they are saved",
    itemTypes: "live as it is saved, so that its products can be sold at once (CAT-31)",
  }
  const versionsOf = (slug: string) => collections.find((kept) => kept.slug === slug)!.versions

  it("a page of the store saves itself as a draft, and a product on a press alone", () => {
    const withDrafts = collections.filter(({ versions }) => versions && versions.drafts)
    expect(slugs(withDrafts)).toEqual([...savesItself, ...savesOnPress].sort())
    for (const slug of savesItself)
      expect(versionsOf(slug), slug).toMatchObject({ drafts: { autosave: { interval: 500 } } })
    for (const slug of savesOnPress)
      expect(versionsOf(slug), slug).toMatchObject({ drafts: { autosave: false } })
    for (const slug of [...savesItself, ...savesOnPress])
      expect(versionsOf(slug), slug).toMatchObject({ maxPerDoc: 100 })
  })

  it("every list with addresses is one of them, or says why not", () => {
    const withAddress = collections.filter((kept) =>
      fieldsOf(kept).some(({ path }) => path === `${kept.slug}.slug`)
    )
    const known = [...savesItself, "products", ...Object.keys(LIVE)].sort()
    expect(slugs(withAddress)).toEqual(known)
  })

  it("nobody but who runs the store reads a version or a draft", async () => {
    const stranger = { req: { user: null } } as never
    for (const { slug, access, versions } of collections.filter(ours)) {
      if (!versions) continue
      expect(await access.readVersions?.(stranger), slug).toBe(false)
      // Which product a shopper sees is a question for the database: tests/int/shown.int.spec.ts asks it.
      if (!savesOnPress.includes(slug))
        expect(await access.read(stranger), slug).toEqual({ _status: { equals: "published" } })
    }
  })
})

describe("CAT-67: what a page needs before it is published", () => {
  it("each page that saves itself says which field is its heading", () => {
    for (const kept of collections.filter(ours)) {
      const headings = fieldsOf(kept).filter(({ field }) => field.custom?.["isHeading"] === true)
      const isWritten = Boolean(
        kept.versions && kept.versions.drafts && kept.versions.drafts.autosave
      )
      expect(headings, kept.slug).toHaveLength(isWritten ? 1 : 0)
    }
  })
})

describe("CAT-60: no field breaks the look", () => {
  /** What the editor of a page's words offers. Each is drawn in the store's own look (components/editorial/prose.tsx). */
  const EDITOR = new Set([
    ...["paragraph", "heading", "bold", "italic", "underline", "orderedList", "unorderedList"],
    ...["indent", "link", "experimental_table", "toolbarFixed", "toolbarInline"],
  ])
  /** Sizes of a thing, and no size on the screen. */
  const OF_A_THING = /^(products\.parcel|media|media\.sizes\..+)\.(width|height)$/
  const found = all.flatMap(fieldsOf)

  it("none takes a piece of code, a colour or a size in pixels", () => {
    for (const { path, field } of found) {
      expect(["code", "json", "point"], path).not.toContain(field.type)
      const names = `${path.split(".").at(-1)} ${"label" in field ? JSON.stringify(field.label) : ""}`
      if (!OF_A_THING.test(path))
        expect(names, path).not.toMatch(
          /colou?r|pixel|\bpx\b|css|html|font|width|height|margin|padding/i
        )
    }
  })

  it("the editor of a page's words offers nothing but what the store draws", () => {
    for (const { path, field } of found) {
      if (field.type !== "richText") continue
      const { editorConfig } = field.editor as unknown as {
        editorConfig: { resolvedFeatureMap: Map<string, unknown> }
      }
      const offered = [...editorConfig.resolvedFeatureMap.keys()]
      expect(
        offered.filter((name) => !EDITOR.has(name)),
        path
      ).toEqual([])
    }
  })
})

describe("CAT-62: a field that shoppers see says where it shows, and how long it may be", () => {
  /** What no shopper reads there, or what another ticket writes. */
  const UNSEEN: Record<string, string> = {
    addresses: "typed by shoppers, in the store's own forms (#22)",
    carts: "a shopper's own",
    changes: "read in the admin panel alone",
    oldAddresses: "read by the store alone",
    orders: "a shopper's own",
    transactions: "a shopper's own",
    users: "no shopper reads another's",
    variantOptions: "the shop plugin's, until ticket #16 draws the choice of an option",
    variantTypes: "the shop plugin's, until ticket #16 draws the choice of an option",
    variants: "the shop plugin's, until ticket #16 draws the choice of an option",
  }
  const UNSEEN_FIELDS: [RegExp, string][] = [
    [/\.(slug|generateSlug)$/, "an address says by itself where it stands"],
    [/\.url$/, "a link's address, under the words that show"],
    [/\.(reference|newTab)$/, "where a link leads, under the words that show"],
    [/\.(id|createdAt|updatedAt|deletedAt|blockName|publishedOn)$/, "no page shows it"],
    [/^(pages|products)\.meta\./, "the Search engines tab shows it as Google does (SEO-5)"],
    [/^crafts\.spellings$|^itemTypes\.everydayNames$/, "what search reads, and no page shows"],
    [/^crafts\.skuWord$|^itemTypes\.skuCode$/, "a part of each SKU"],
    [
      /^products\.(hsCode|parcel\..+|variantTypes|variants|craft|itemType|category)$/,
      "for the courier and the invoice, or named in its own list",
    ],
    [/^products\.photographs\.variantOption$/, "which option the photograph is of"],
    [
      /^media\.(sizes\..+|filename|mimeType|thumbnailURL|filesize|width|height|focal[XY]|prefix|_objectKey)$/,
      "what the file says by itself",
    ],
  ]
  /** CAT-53 gives these their longest length, with ticket #9. */
  const LENGTH_WAITS = ["crafts.summary", "products.description", "products.sku", "products.title"]
  const CONTENT = ["text", "textarea", "richText", "upload", "number", "date", "relationship"]
  const seen = all
    .filter(({ slug }) => !(slug in UNSEEN))
    .flatMap(fieldsOf)
    .filter(
      ({ path, field }) =>
        CONTENT.includes(field.type) && !UNSEEN_FIELDS.some(([unseen]) => unseen.test(path))
    )

  it.each(seen.map((found) => [found.path, found] as const))("%s", (path, { field, says }) => {
    expect(says).toMatch(/\bshown\b/i)
    if (field.type !== "text" && field.type !== "textarea") return
    if (LENGTH_WAITS.includes(path)) return
    expect(field.maxLength, "its longest length").toBeGreaterThan(0)
    expect(says).toContain(`Up to ${field.maxLength} letters.`)
  })

  it("names no field as waiting that has its length", () => {
    const waiting = seen.filter(
      ({ field }) => (field.type === "text" || field.type === "textarea") && !field.maxLength
    )
    expect(waiting.map(({ path }) => path).sort()).toEqual(LENGTH_WAITS)
  })
})
