import configPromise from "@payload-config"
import type { Field } from "payload"
import type { ComponentProps, ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { Frame } from "@/lib/data/frame"
import type { Media, Page, Product } from "@/payload-types"

import { fieldsIn } from "../../tests/stack/fields"
import { heading, line, richText, say } from "../../tests/stack/rich-text"

import { WrittenPage } from "./information/written-page"
import { AnnouncementBar } from "./layout/announcement-bar"
import { HELP_LINKS } from "./layout/navigation.fixtures"
import { SiteFooter } from "./layout/site-footer"
import { SiteHeader } from "./layout/site-header"
import { MenuDrawer } from "./layout/menu-drawer"
import { MenuHelp } from "./layout/menu-help"
import { ProductPage } from "./product/product-page"

// What the store owner edits is what a page shows (CAT-59), however many things a list of theirs holds (CAT-63). Each
// part of a page is drawn here by itself. tests/e2e holds the same parts to their room at six widths.

vi.mock("next/link", () => ({
  default: ({
    href,
    prefetch: _,
    children,
    ...rest
  }: Omit<ComponentProps<"a">, "href"> & {
    href: { pathname?: string } | string
    prefetch?: boolean
  }) => (
    <a href={typeof href === "string" ? href : (href.pathname ?? "")} {...rest}>
      {children}
    </a>
  ),
}))
// The menu opens over the page, where nothing is drawn ahead.
vi.mock("@/components/ui/sheet", () => {
  const inPlace = ({ children }: { children?: ReactNode }) => <div>{children}</div>
  return { Sheet: inPlace, SheetContent: inPlace, SheetClose: () => null, SheetTitle: () => null }
})
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}))

const many = <Thing,>(count: number, thing: (at: number) => Thing) =>
  Array.from({ length: count }, (_, at) => thing(at))
const words = (text: string) => richText(line(say(text))) as Page["hero"]["richText"]
const link = (label: string) => ({ type: "custom" as const, label, url: "/about" })
const photograph = (at: number) =>
  ({
    id: at + 1,
    alt: `Photograph ${at}`,
    url: `/api/media/file/${at}.webp`,
    width: 1200,
    height: 900,
  }) as unknown as Media

const page = (own: object) =>
  ({
    id: 1,
    title: "About",
    slug: "about",
    hero: { type: "none" },
    layout: [],
    ...own,
  }) as unknown as Page
const product = (own: object) =>
  ({ id: 1, title: "A bowl", slug: "a-bowl", ...own }) as unknown as Product
/** It, sold as one option, with what a case gives the option of its own. */
const inOption = (own: object) => {
  const option = { id: 1, product: 1, options: [], inventory: 9, _status: "published", ...own }
  return product({ enableVariants: true, variants: { docs: [option] } })
}
const FRAME: Frame = {
  announcement: [],
  header: [],
  menu: [],
  menuHelp: [],
  footer: [],
  legal: [],
  signOff: null,
  lastSentence: null,
  business: {
    projectOf: null,
    legalName: null,
    gstin: null,
    blurb: null,
    supportHours: null,
    whatsApp: null,
  },
  ownLinks: [],
}
const item = (at: number) => ({ label: `Link ${at}`, href: { pathname: "/about" } })
const block = (own: object) => <WrittenPage page={page({ layout: [own] })} />

const dom = (drawn: ReactNode) =>
  // eslint-disable-next-line store/no-raw-html -- React drew it from the store's own parts, and escaped each word
  new DOMParser().parseFromString(renderToStaticMarkup(drawn), "text/html")
/** What a reader sees of it: no data for search engines, and nothing that is said to a screen reader alone. */
function textOf(drawn: ReactNode) {
  const { body } = dom(drawn)
  for (const unseen of body.querySelectorAll("script, .sr-only")) unseen.remove()
  return body.textContent.replaceAll("\u00a0", " ")
}

/** A list that the store owner fills: how many things it holds as it is drawn, how it is drawn, and what one of them is. */
type List = Readonly<{
  usual: number
  draw: (things: number) => ReactNode
  /** One of them, by its words or by what it is drawn as. */
  one: (at: number) => string
  /** What its section is made of, which goes with the last of them. */
  section?: string
}>

/** The lists that a product and each of its options have alike (CAT-70), drawn by what `of` makes of them. */
const listsIn = (list: "products" | "variants", of: typeof product): Record<string, List> => ({
  [`${list}.sizes`]: {
    usual: 2,
    draw: (things) => (
      <ProductPage
        product={of({
          sizes: many(things, (at) => ({
            id: at,
            measure: "length",
            centimetres: 10,
            of: `part${at}`,
          })),
        })}
      />
    ),
    one: (at) => `part${at}`,
    section: "dl.\\@container",
  },
  [`${list}.included`]: {
    usual: 1,
    draw: (things) => (
      <ProductPage
        product={of({
          included: many(things, (at) => ({ id: at, quantity: 1, item: `bowl${at}` })),
        })}
      />
    ),
    one: (at) => `bowl${at}`,
    section: "dl.\\@container",
  },
  [`${list}.notIncluded`]: {
    usual: 3,
    draw: (things) => (
      <ProductPage
        product={of({
          included: [{ quantity: 1, item: "bowl" }],
          notIncluded: many(things, (at) => `vase${at}`),
        })}
      />
    ),
    one: (at) => `ase${at}`,
  },
})

const LISTS: Record<string, List> = {
  "pages.hero.links": {
    usual: 1,
    draw: (things) => (
      <WrittenPage
        page={page({
          hero: {
            type: "lowImpact",
            links: many(things, (at) => ({ id: at, link: link(`Button ${at}`) })),
          },
        })}
      />
    ),
    one: (at) => `Button ${at}`,
  },
  "pages.hero.photographs": {
    usual: 6,
    draw: (things) => (
      <WrittenPage
        page={page({ hero: { type: "photographs", photographs: many(things, photograph) } })}
      />
    ),
    one: (at) => `Photograph ${at}`,
  },
  "pages.layout": {
    usual: 2,
    draw: (things) => (
      <WrittenPage
        page={page({
          layout: many(things, (at) => ({ id: at, blockType: "band", heading: `Band ${at}` })),
        })}
      />
    ),
    one: (at) => `Band ${at}`,
    section: "section",
  },
  "pages.layout.statements.statements": {
    usual: 3,
    draw: (things) =>
      block({
        blockType: "statements",
        heading: "How",
        statements: many(things, (at) => ({ id: at, icon: "box", title: `Statement ${at}` })),
      }),
    one: (at) => `Statement ${at}`,
    section: "section",
  },
  "pages.layout.cta.links": {
    usual: 1,
    draw: (things) =>
      block({
        blockType: "cta",
        richText: words("Ask us"),
        links: many(things, (at) => ({ id: at, link: link(`Button ${at}`) })),
      }),
    one: (at) => `Button ${at}`,
  },
  "pages.layout.content.columns": {
    usual: 2,
    draw: (things) =>
      block({
        blockType: "content",
        columns: many(things, (at) => ({ id: at, size: "half", richText: words(`Column ${at}`) })),
      }),
    one: (at) => `Column ${at}`,
  },
  "products.photographs": {
    usual: 3,
    draw: (things) => (
      <ProductPage
        product={product({
          photographs: many(things, (at) => ({ id: at, image: photograph(at) })),
        })}
      />
    ),
    one: (at) => `Photograph ${at}`,
  },
  "products.materials": {
    usual: 2,
    draw: (things) => (
      <ProductPage
        product={product({ materials: many(things, (at) => ({ id: at, title: `Silk${at}` })) })}
      />
    ),
    one: (at) => `ilk${at}`,
    section: "dl.\\@container",
  },
  "products.otherFacts": {
    usual: 2,
    draw: (things) => (
      <ProductPage
        product={product({
          otherFacts: many(things, (at) => ({ id: at, name: `Fact ${at}`, value: "Yes" })),
        })}
      />
    ),
    one: (at) => `Fact ${at}`,
    section: "dl.\\@container",
  },
  ...listsIn("products", product),
  ...listsIn("variants", inOption),
  "header.announcement": {
    usual: 2,
    draw: (things) => <AnnouncementBar sentences={many(things, (at) => `Sentence ${at}`)} />,
    one: (at) => `Sentence ${at}`,
    section: "[aria-label=Announcements]",
  },
  "header.links": {
    usual: 7,
    draw: (things) => <SiteHeader frame={{ ...FRAME, header: many(things, item) }} />,
    one: (at) => `Link ${at}`,
  },
  "header.menuLinks": {
    usual: 7,
    draw: (things) => (
      <MenuDrawer
        items={many(things, item)}
        ownLinks={[]}
        help={null}
        lockup={null}
        open
        isByKey={false}
        onOpenChange={() => undefined}
        opener={{ current: null }}
      />
    ),
    one: (at) => `Link ${at}`,
    section: "nav",
  },
  "header.helpLinks": {
    usual: 4,
    draw: (things) => (
      <MenuHelp
        links={many(things, (at) => ({ ...HELP_LINKS[0], label: `Help ${at}` }))}
        hours={null}
      />
    ),
    one: (at) => `Help ${at}`,
    section: "section",
  },
  "footer.columns": {
    usual: 2,
    draw: (things) => (
      <SiteFooter
        frame={{
          ...FRAME,
          footer: many(things, (at) => ({ heading: `Column ${at}`, links: [item(0)] })),
        }}
      />
    ),
    one: (at) => `Column ${at}`,
  },
  "footer.columns.links": {
    usual: 4,
    draw: (things) => (
      <SiteFooter
        frame={{
          ...FRAME,
          footer: things > 0 ? [{ heading: "Help", links: many(things, item) }] : [],
        }}
      />
    ),
    one: (at) => `Link ${at}`,
  },
  "footer.legalLinks": {
    usual: 3,
    draw: (things) => <SiteFooter frame={{ ...FRAME, legal: many(things, item) }} />,
    one: (at) => `Link ${at}`,
  },
}

/** The lists whose page comes with a later ticket, which draws them here then. */
const WAITS = {
  "crafts.photographs": "#17",
  "crafts.sources": "#17",
}

const configured = await configPromise
/** Each list that the store owner fills and shoppers read, by its path. */
function listsOfConfig() {
  const { collections, globals } = configured
  const SHOWN = ["pages", "products", "variants", "crafts", "header", "footer", "business"]
  /** What no page lists: search reads the names, and the shop plugin has its own for options. */
  const UNSEEN =
    /^(crafts\.spellings|products\.(variantTypes|variants|photographs\..+)|variants\.options)$/
  const isList = (field: Field) =>
    field.type === "array" ||
    field.type === "blocks" ||
    ("hasMany" in field && field.hasMany === true)
  return new Map(
    [...collections, ...globals]
      .filter(({ slug }) => SHOWN.includes(slug))
      .flatMap(({ slug, fields }) => fieldsIn(fields, slug))
      .filter(({ field, path }) => isList(field) && !UNSEEN.test(path))
      .map(({ field, path }) => [path, "maxRows" in field ? field.maxRows : undefined])
  )
}
const inConfig = listsOfConfig()

describe("CAT-63: a list holds however many things it is given", () => {
  it("each list of the admin panel that shoppers read is drawn here", () => {
    expect([...inConfig.keys()].sort()).toEqual(
      [...Object.keys(LISTS), ...Object.keys(WAITS)].sort()
    )
  })

  it.each(Object.entries(LISTS))(
    "%s: none, one, the usual number and three times as many",
    (path, { usual, draw, one, section }) => {
      const most = inConfig.get(path) ?? Infinity
      for (const things of new Set([0, 1, usual, Math.min(3 * usual, most)])) {
        const drawn = draw(things)
        const { body } = dom(drawn)
        const seen = `${textOf(drawn)} ${[...body.querySelectorAll("img")].map(({ alt }) => alt).join(" ")}`
        for (const at of many(things, (at) => at))
          expect(seen, `${things} things`).toContain(one(at))
        expect(seen, `${things} things`).not.toContain(one(things))
        // Nothing is left of a section that has none: no heading, no room and no line.
        if (section && things === 0) expect(body.querySelector(section), "its section").toBeNull()
        if (section && things > 0) expect(body.querySelector(section), "its section").not.toBeNull()
        for (const empty of body.querySelectorAll("ul, ol, dl, nav, p:not([role=status]), h2, h3"))
          expect(
            empty.textContent.trim(),
            `an empty ${empty.tagName}, with ${things} things`
          ).not.toBe("")
      }
    }
  )
})

// What the form says under a field is a promise of the store's, and no list of words can hold it true.
describe("CAT-62: a field that says it shows on a product's page shows there", () => {
  /** What the page says for each of them, by a product that has nothing else. */
  const SAYS: Record<string, readonly [own: object, says: string]> = {
    title: [{ title: "A tray" }, "A tray"],
    subtitle: [{ subtitle: "For tea" }, "For tea"],
    description: [{ description: "It is round." }, "It is round."],
    photographs: [{ photographs: [{ id: 1, image: photograph(7) }] }, "Photograph 7"],
    "photographs.image": [{ photographs: [{ id: 1, image: photograph(7) }] }, "Photograph 7"],
    "photographs.shows": [
      { photographs: many(2, (at) => ({ id: at, image: photograph(at), shows: "reverse" })) },
      "The reverse. Photo 2 of 2",
    ],
    district: [{ craft: { id: 1, title: "Kantha" }, district: "Birbhum" }, "from Birbhum"],
    state: [{ craft: { id: 1, title: "Kantha" }, state: "in-wb" }, "from West Bengal"],
    materials: [{ materials: [{ id: 1, title: "Wood" }] }, "Wood"],
    makingMethod: [{ makingMethod: { id: 1, title: "Turned" } }, "Turned"],
    sizes: [{ sizes: [{ id: 1, measure: "height", centimetres: 31 }] }, "31 cm"],
    "sizes.measure": [{ sizes: [{ id: 1, measure: "height", centimetres: 31 }] }, "Height"],
    "sizes.centimetres": [{ sizes: [{ id: 1, measure: "height", centimetres: 31 }] }, "31 cm"],
    "sizes.of": [{ sizes: [{ id: 1, measure: "height", centimetres: 31, of: "Lid" }] }, "Lid"],
    otherFacts: [{ otherFacts: [{ id: 1, name: "Pattern", value: "Fish" }] }, "Fish"],
    "otherFacts.name": [{ otherFacts: [{ id: 1, name: "Pattern", value: "Fish" }] }, "Pattern"],
    "otherFacts.value": [{ otherFacts: [{ id: 1, name: "Pattern", value: "Fish" }] }, "Fish"],
    included: [{ included: [{ id: 1, quantity: 2, item: "lids" }] }, "lids"],
    "included.quantity": [{ included: [{ id: 1, quantity: 2, item: "lids" }] }, "Two lids"],
    "included.item": [{ included: [{ id: 1, quantity: 2, item: "lids" }] }, "lids"],
    "included.note": [
      { included: [{ id: 1, quantity: 2, item: "lids", note: "of cane" }] },
      "of cane",
    ],
    notIncluded: [{ notIncluded: ["vase"] }, "Vase not included"],
    care: [{ care: "Dust it." }, "Dust it."],
    stockNature: [{ stockNature: "one_of_a_kind", inventory: 1 }, "One of a kind"],
    assortedNote: [{ stockNature: "assorted", assortedNote: "We choose." }, "We choose."],
    priceInINR: [{ priceInINR: 149900 }, "₹1,499"],
    inventory: [{ stockNature: "small_batch", inventory: 3 }, "3 left in this batch"],
    sku: [{ sku: "KANTHA-SAR-001" }, "KANTHA-SAR-001"],
  }
  /** The fields that an option has too, in the product's own words (CAT-70). Each shows for the option that is shown. */
  const OF_OPTION = Object.entries(SAYS).filter(([path]) =>
    /^(sizes|included|notIncluded|priceInINR|sku)\b/.test(path)
  )
  /** Shown somewhere else, or on this page with a later ticket. */
  const ELSEWHERE = {
    arrivedOn: "the home and the shop's order (#18 and #13)",
    "photographs.variantOption": "the choice of an option (#16)",
  }
  const { collections } = configured
  const claimsOf = (list: string) =>
    fieldsIn(collections.find(({ slug }) => slug === list)!.fields)
      .filter(
        ({ field, says }) =>
          "name" in field && field.type !== "ui" && /(?<!not )\bshown\b/i.test(says)
      )
      .map(({ path }) => path)
      .filter((path) => !path.endsWith(".id"))
      .sort()

  it("each of them is drawn here, or says where else it shows", () => {
    const known = [...Object.keys(SAYS), ...Object.keys(ELSEWHERE)].sort()
    expect(claimsOf("products")).toEqual(known)
    expect(claimsOf("variants")).toEqual(OF_OPTION.map(([path]) => path).sort())
  })

  it.each([
    ...Object.entries(SAYS).map(([path, each]) => [path, product, ...each] as const),
    ...OF_OPTION.map(([path, each]) => [`${path} of an option`, inOption, ...each] as const),
  ])("%s", (path, of, own, says) => {
    const seen = (filled: object) => {
      const drawn = <ProductPage product={of(filled)} />
      const { body } = dom(drawn)
      const named = [...body.querySelectorAll("img, button")].map((each) =>
        each instanceof HTMLImageElement ? each.alt : each.ariaLabel
      )
      return `${textOf(drawn)} ${named.join(" ")}`
    }
    expect(seen(own)).toContain(says)
    if (path !== "title") expect(seen({})).not.toContain(says)
  })
})

// DESIGN.md, the Rupee Rule. The drawings have the one in Seller details so too.
it("every amount on a product's page is bold, in figures of one width", () => {
  const { body } = dom(<ProductPage product={product({ priceInINR: 149900, inventory: 3 })} />)
  const amounts = [...body.querySelectorAll("main *, body *")].filter(
    ({ children, textContent }) => children.length === 0 && textContent.includes("₹")
  )
  expect(amounts.map(({ textContent }) => textContent)).toEqual(["₹1,499", "₹1,499"])
  for (const { classList } of amounts) {
    expect([...classList]).toContain("tabular-nums")
    expect([...classList].some((name) => name === "font-bold" || name === "text-price")).toBe(true)
  }
})

describe("CAT-59: what a page says is what the store owner wrote", () => {
  const mark = (name: string) => `Written ${name}.`

  it("a page of the store says nothing else, but for the way home", () => {
    const layout: Record<Page["layout"][number]["blockType"], object> = {
      band: { heading: mark("band"), richText: words(mark("band’s words")) },
      statements: {
        heading: mark("statements"),
        statements: [{ id: 1, icon: "box", title: mark("statement"), text: mark("its text") }],
      },
      cta: {
        richText: richText(heading("h2", mark("call"))),
        links: [{ id: 1, link: link(mark("call’s button")) }],
      },
      content: {
        columns: [
          {
            id: 1,
            richText: words(mark("column")),
            enableLink: true,
            link: link(mark("column’s button")),
          },
        ],
      },
      mediaBlock: { media: { ...photograph(0), caption: words(mark("caption")) } },
      banner: { style: "info", content: words(mark("notice")) },
    }
    const drawn = (
      <WrittenPage
        page={page({
          title: mark("title"),
          hero: {
            type: "photographs",
            greeting: mark("greeting"),
            richText: words(mark("opening")),
            links: [{ id: 1, link: link(mark("button")) }],
            photographs: [photograph(1)],
          },
          layout: Object.entries(layout).map(([blockType, own], id) => ({ id, blockType, ...own })),
        })}
      />
    )
    const written = textOf(drawn).match(/Written [^.]*\./g) ?? []
    // The title stands in the way back too.
    expect(new Set(written).size).toBe(15)
    expect(
      textOf(drawn)
        .replace(/Written [^.]*\./g, "")
        .trim()
      // The way home stands there twice: one for a phone, and one for a laptop.
    ).toBe("HomeHome")
    expect([...dom(drawn).querySelectorAll("img")].map(({ alt }) => alt)).toEqual([
      "Photograph 1",
      "Photograph 0",
    ])
  })

  it("the footer says nothing else, but for the year and what the GSTIN is", () => {
    const business = {
      ...FRAME.business,
      projectOf: mark("body"),
      legalName: mark("seller"),
      gstin: mark("number"),
      blurb: mark("blurb"),
    }
    const frame = {
      ...FRAME,
      signOff: mark("sign-off"),
      lastSentence: mark("last sentence"),
      business,
      footer: [{ heading: mark("heading"), links: [{ ...item(0), label: mark("link") }] }],
      legal: [{ ...item(1), label: mark("legal link") }],
    }
    const says = textOf(<SiteFooter frame={frame} />)
    expect(new Set(says.match(/Written [^.]*\./g)).size).toBe(9)
    const own = says
      .replace(/Written [^.]*\./g, "")
      .replace(/\s+/g, " ")
      .trim()
    expect(own).toBe(`artisankatha© ${new Date().getFullYear()} . GSTIN ().`)
  })
})
