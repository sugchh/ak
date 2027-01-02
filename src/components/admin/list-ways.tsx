import { Link } from "@payloadcms/ui"
import type { BeforeListTableServerProps } from "payload"

import { verdictsNow } from "@/lib/data/verdicts"
import { HIDDEN_PRODUCTS, WITHOUT_SIZE } from "@/lib/field-address"

import "./verdict.css"

/** Above the list of products: the ones that are hidden from the store (CAT-13), and those of which something is sold without a size (CAT-8). */
export async function ListWays({ payload }: BeforeListTableServerProps) {
  const verdicts = [...(await verdictsNow({ payload })).values()]
  const hidden = verdicts.filter(({ state }) => state === "hidden").length
  const { admin } = payload.config.routes
  const list = `${admin}/collections/products`
  return (
    <nav className="list-ways" aria-label="Some of the products">
      <Link href={list}>All products</Link>
      <Link href={`${admin}${HIDDEN_PRODUCTS}`}>Hidden from the store ({hidden})</Link>
      <Link href={`${list}?${WITHOUT_SIZE}`}>Sold without a size</Link>
    </nav>
  )
}
