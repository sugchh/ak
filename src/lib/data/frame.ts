import configPromise from "@payload-config"
import { getPayload } from "payload"
import { cache } from "react"

import type { NavItem } from "@/components/layout/navigation"
import { HERE } from "@/lib/address"
import { curly } from "@/lib/curly"
import { addressOfLink } from "@/lib/link-address"
import { OWN_LINKS } from "@/lib/own-pages"
import { inSmallLetters } from "@/lib/small-letters"
import type { Header } from "@/payload-types"

import { pagesAmong } from "./answered"
import { forSaleBy } from "./for-sale"

// What the store's frame shows around each page: the links and the words that the store owner edits in
// the Header, Footer and Business details settings. Each setting is read as a visitor may read it, so a
// link to a page that isn't published comes without the page, and shows nowhere.

type FrameLink = NonNullable<Header["links"]>[number]["link"]

/** A path of this store in its parts, and any other address as it is. */
function hrefOf(address: string): NavItem["href"] {
  if (!address.startsWith("/")) return address
  const { pathname, searchParams, hash } = new URL(address, HERE)
  const query = [...new Set(searchParams.keys())].map((key) => {
    const values = searchParams.getAll(key)
    return [key, values.length > 1 ? values : values[0]] as const
  })
  return {
    // The store answers a path with a slash at its end at the one without, and one with capital letters
    // in small letters.
    pathname: inSmallLetters(pathname.replace(/(?<=.)\/$/, "")),
    ...(query.length > 0 && { query: Object.fromEntries(query) }),
    ...(hash && { hash: hash.slice(1) }),
  }
}

const pathOf = ({ href }: NavItem) => (typeof href === "string" ? null : (href.pathname ?? null))

type Lists = NonNullable<FrameLink["reference"]>["relationTo"]
/** What has a product for sale in each list that a link may lead to, by its number. A page needs none. */
type ForSale = Readonly<Record<Exclude<Lists, "pages">, ReadonlySet<number>>>

/** Whether a link leads to a category, say, with nothing for sale, which no shopper needs. */
const isToNothingForSale = ({ type, reference }: FrameLink, forSale: ForSale) =>
  type === "reference" &&
  !!reference &&
  reference.relationTo !== "pages" &&
  typeof reference.value === "object" &&
  !forSale[reference.relationTo].has(reference.value.id)

/** The rows of a setting as the frame draws them: a link that leads nowhere is left out. */
function itemsOf<Row extends { link: FrameLink }>(
  rows: Row[] | null | undefined,
  forSale: ForSale
) {
  return (rows ?? []).flatMap((row) => {
    const address = addressOfLink(row.link)
    if (!address || isToNothingForSale(row.link, forSale)) return []
    const { label, newTab } = row.link
    return [
      { row, item: { label: curly(label), href: hrefOf(address), ...(newTab && { newTab }) } },
    ]
  })
}

/** A field as it was typed. An emptied one is kept in the admin panel as no words or as nothing. */
const typedIn = (field: string | null | undefined) => field?.trim() || null
/** A field that a shopper reads. */
const curlyOrNone = (field: string | null | undefined) => curly(typedIn(field) ?? "") || null

/** The frame's links and words. A page reads them once, however many of its parts ask. */
export const readFrame = cache(async () => {
  const payload = await getPayload({ config: configPromise })
  const asVisitor = { depth: 1, overrideAccess: false }
  const [header, footer, business, categories, crafts, itemTypes] = await Promise.all([
    payload.findGlobal({ slug: "header", ...asVisitor }),
    payload.findGlobal({ slug: "footer", ...asVisitor }),
    payload.findGlobal({ slug: "business", ...asVisitor }),
    forSaleBy(payload, "category"),
    forSaleBy(payload, "craft"),
    forSaleBy(payload, "itemType"),
  ])
  const forSale: ForSale = { categories, crafts, itemTypes }

  const links = itemsOf(header.links, forSale)
  const menu = itemsOf(header.menuLinks, forSale)
  const menuHelp = itemsOf(header.helpLinks, forSale)
  const columns = (footer.columns ?? []).map((column) => ({
    heading: curly(column.heading),
    links: itemsOf(column.links, forSale),
  }))
  const legal = itemsOf(footer.legalLinks, forSale)

  const all = [links, menu, menuHelp, legal, ...columns.map((column) => column.links)].flat()
  const paths = all.flatMap(({ item }) => pathOf(item) ?? [])
  const answered = await pagesAmong({ payload }, [...new Set([...paths, ...OWN_LINKS])])
  const shown = <Row extends { item: NavItem }>(rows: Row[]): Row[] =>
    rows.filter(({ item }) => answered.has(pathOf(item) ?? "") || pathOf(item) === null)
  const itemsShown = (rows: { item: NavItem }[]) => shown(rows).map(({ item }) => item)

  return {
    announcement: (header.announcement ?? []).map(({ sentence }) => curly(sentence)),
    header: itemsShown(links),
    menu: itemsShown(menu),
    menuHelp: shown(menuHelp).map(({ row, item }) => ({ ...item, icon: row.icon })),
    footer: columns
      .map((column) => ({ ...column, links: itemsShown(column.links) }))
      .filter((column) => column.links.length > 0),
    legal: itemsShown(legal),
    signOff: curlyOrNone(footer.signOff),
    lastSentence: curlyOrNone(footer.lastSentence),
    business: {
      projectOf: curlyOrNone(business.projectOf),
      legalName: curlyOrNone(business.legalName),
      gstin: typedIn(business.gstin),
      blurb: curlyOrNone(business.blurb),
      supportHours: curlyOrNone(business.supportHours),
      whatsApp: typedIn(business.whatsApp),
    },
    /** Which of the links that the frame places by itself have a page. */
    ownLinks: OWN_LINKS.filter((path) => answered.has(path)),
  }
})

export type Frame = Awaited<ReturnType<typeof readFrame>>
