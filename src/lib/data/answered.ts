import type { Payload, PayloadRequest } from "payload"

import { OWN_PAGES, WRITTEN_PAGES } from "@/lib/own-pages"

import { addressNow } from "./old-addresses"
import { shownProducts } from "./verdicts"

/** Who asks: a page of the store, or a save in the admin panel, whose own transaction the questions then join. */
export type Asking = Readonly<{ payload: Payload; req?: PayloadRequest }>

/** The names among these that a list has a page of its own for, such as each product that is published. */
async function namesIn(
  { payload, req }: Asking,
  collection: "pages" | "products",
  names: string[]
): Promise<string[]> {
  // Whoever runs the store reads a draft too, and a product that is hidden. A link of theirs is for shoppers.
  const shown =
    collection === "products" ? [{ id: { in: await shownProducts(req ?? { payload }) } }] : []
  const { docs } = await payload.find({
    collection,
    depth: 0,
    overrideAccess: false,
    pagination: false,
    select: { slug: true },
    where: { and: [{ slug: { in: names } }, { _status: { equals: "published" } }, ...shown] },
    ...(req && { req }),
  })
  return docs.map(({ slug }) => slug)
}

/** The paths among these that a product was published at before, and that lead to it now. */
async function movedAmong(asking: Asking, paths: string[]): Promise<string[]> {
  const moved: string[] = []
  for (const path of paths) if (await addressNow(asking, path)) moved.push(path)
  return moved
}

/**
 * The paths among these that a page answers. A link follows a page, a product, a category, a craft and an item
 * type as each is published, moved, sold out or taken away in the admin panel (hooks/redrawFrame.ts). An order
 * takes stock off with no hook of Payload's, so after one a link follows within the hour that a page is kept.
 */
export async function pagesAmong(asking: Asking, paths: string[]): Promise<Set<string>> {
  const written = paths.filter((path) => WRITTEN_PAGES.has(path)).map((path) => path.slice(1))
  const ofProducts = paths.filter((path) => /^\/products\/[^/]+$/.test(path))
  const names = ofProducts.map((path) => path.slice("/products/".length))
  const pages = await namesIn(asking, "pages", written)
  const products = (await namesIn(asking, "products", names)).map((name) => `/products/${name}`)
  const moved = ofProducts.filter((path) => !products.includes(path))
  return new Set([
    ...paths.filter((path) => OWN_PAGES.has(path) || path.startsWith("/api/media/file/")),
    ...pages.map((name) => `/${name}`),
    ...products,
    ...(await movedAmong(asking, moved)),
  ])
}
