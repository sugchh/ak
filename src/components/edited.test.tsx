import configPromise from "@payload-config"
import type { Field } from "payload"
import type { ComponentProps, ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { Frame } from "@/lib/data/frame"
import type { Media, Page, Product } from "@/payload-types"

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
  "products.sizes": {
    usual: 2,
    draw: (things) => (
      <ProductPage
        product={product({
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
  "products.included": {
    usual: 1,
    draw: (things) => (
      <ProductPage
        product={product({
          included: many(things, (at) => ({ id: at, quantity: 1, item: `bowl${at}` })),
        })}
      />
    ),
    one: (at) => `bowl${at}`,
    section: "dl.\\@container",
  },
  "products.notIncluded": {
    usual: 3,
    draw: (things) => (
      <ProductPage
        product={product({
          included: [{ quantity: 1, item: "bowl" }],
          notIncluded: many(things, (at) => `vase${at}`),
        })}
      />
    ),
    one: (at) => `ase${at}`,
  },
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

/** Each list that the store owner fills and shoppers read, by its path. */
async function listsOfConfig() {
  const { collections, globals } = await configPromise
  const SHOWN = ["pages", "products", "crafts", "header", "footer", "business"]
  /** What no page lists: search reads the names, and the shop plugin has its own for options. */
  const UNSEEN = /^(crafts\.spellings|products\.(variantTypes|variants)|products\.photographs\..+)$/
  const isList = (field: Field) =>
    field.type === "array" ||
    field.type === "blocks" ||
    ("hasMany" in field && field.hasMany === true)
  const listsIn = (fields: Field[], over: string): [string, number | undefined][] =>
    fields.flatMap((field): [string, number | undefined][] => {
      if (field.type === "tabs")
        return field.tabs.flatMap((tab) =>
          listsIn(tab.fields, "name" in tab && tab.name ? `${over}.${tab.name}` : over)
        )
      const path = "name" in field && field.name ? `${over}.${field.name}` : over
      const own: [string, number | undefined][] = isList(field)
        ? [[path, "maxRows" in field ? field.maxRows : undefined]]
        : []
      if (field.type === "blocks")
        return [
          ...own,
          ...field.blocks.flatMap((one) => listsIn(one.fields, `${path}.${one.slug}`)),
        ]
      return "fields" in field ? [...own, ...listsIn(field.fields, path)] : own
    })
  const all = [...collections, ...globals].filter(({ slug }) => SHOWN.includes(slug))
  return new Map(
    all.flatMap(({ slug, fields }) => listsIn(fields, slug)).filter(([path]) => !UNSEEN.test(path))
  )
}
const inConfig = await listsOfConfig()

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
