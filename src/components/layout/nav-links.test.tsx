import { use, type ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { UrlObject } from "node:url"
import { describe, expect, it, vi } from "vitest"

import { NavLinks } from "./nav-links"
import { HEADER_LINKS } from "./navigation.fixtures"

// The header's navigation (DESIGN.md, Header).

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: Omit<ComponentProps<"a">, "href"> & { href: UrlObject }) => (
    <a
      href={`${href.pathname ?? ""}${href.query ? `?${new URLSearchParams(href.query as Record<string, string>)}` : ""}`}
      {...rest}
    >
      {children}
    </a>
  ),
}))

// The router's two hooks, over an address the test sets. A page drawn ahead of time has no
// address: there the part that reads it waits, as it does here on a promise that never settles.
const address = vi.hoisted(() => ({ path: "/", query: "", known: true }))
const NEVER = new Promise<never>(() => {})
vi.mock("next/navigation", () => ({
  usePathname: () => address.path,
  useSearchParams: () => (address.known ? new URLSearchParams(address.query) : use(NEVER)),
}))

/** The row's links as the server writes them, on a page at this address. */
function linksAt(path: string, query = "", known = true): string[] {
  Object.assign(address, { path, query, known })
  return renderToStaticMarkup(<NavLinks items={HEADER_LINKS} />).match(/<a\b[^>]*>/g) ?? []
}
const marked = (links: string[]) => links.filter((link) => link.includes('aria-current="page"'))
const LABELS = [
  "All pieces",
  "Crafts of India",
  "Gifts under ₹1,000",
  "About the stall",
  "Delivery and returns",
]

describe("the header's navigation", () => {
  it("holds a link to the shop, to the crafts, to the gifts and to two written pages, in the navigation's order", () => {
    const markup = renderToStaticMarkup(<NavLinks items={HEADER_LINKS} />)

    expect(markup).toMatch(/^<ul\b/)
    expect([...markup.matchAll(/<a\b[^>]*>([^<]+)<\/a>/g)].map((link) => link[1])).toEqual(LABELS)
    expect([...markup.matchAll(/<a href="([^"]*)"/g)].map((link) => link[1])).toEqual([
      "/shop",
      "/crafts",
      "/shop?price=under-1000",
      "/about",
      "/policies/delivery-and-returns",
    ])
  })

  it("marks the item of the page shown with aria-current, and no other item", () => {
    expect(marked(linksAt("/about"))).toEqual([
      expect.stringContaining('data-label="About the stall"'),
    ])
    expect(marked(linksAt("/shop", "sort=price_asc"))).toEqual([
      expect.stringContaining('data-label="All pieces"'),
    ])
    expect(marked(linksAt("/shop", "type=diary&price=under-1000"))).toEqual([
      expect.stringContaining('data-label="Gifts under ₹1,000"'),
    ])
  })

  it("marks Crafts of India, and no other item, on the crafts' page and on each craft's own", () => {
    for (const path of ["/crafts", "/crafts/kantha"]) {
      expect(marked(linksAt(path))).toEqual([
        expect.stringContaining('data-label="Crafts of India"'),
      ])
    }
  })

  it("marks nothing on a page the navigation doesn't name", () => {
    expect(marked(linksAt("/"))).toEqual([])
    expect(marked(linksAt("/products/sky-blue-floral-diary"))).toEqual([])
  })

  it("hangs the mark on aria-current alone, so every item carries the same classes", () => {
    const classes = linksAt("/about").map((link) => /class="([^"]*)"/.exec(link)?.[1])

    expect(new Set(classes).size).toBe(1)
    expect(classes[0]).toContain("font-semibold")
    expect(classes[0]).toContain("aria-[current=page]:font-bold")
    expect(classes[0]).toContain("aria-[current=page]:decoration-3")
  })

  it("keeps each cell the width of its words at 600 and at 700, so the mark moves no other item", () => {
    const links = linksAt("/about")

    expect(links.map((link) => /data-label="([^"]*)"/.exec(link)?.[1])).toEqual(LABELS)
    // An invisible copy of the words at the weight they aren't drawn in: 700 under an item at
    // rest, 600 under the current one. A browser may draw either weight the wider.
    for (const link of links) {
      expect(link).toContain("after:invisible")
      expect(link).toContain("after:content-[attr(data-label)_/_")
      expect(link).toContain(" after:font-bold")
      expect(link).toContain("aria-[current=page]:after:font-semibold")
    }
  })

  it("draws every link, unmarked, while the page has no address yet", () => {
    const links = linksAt("/about", "", false)

    expect(links).toHaveLength(LABELS.length)
    expect(marked(links)).toEqual([])
  })
})
