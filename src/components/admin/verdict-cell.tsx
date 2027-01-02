import { Link } from "@payloadcms/ui"
import type { Payload } from "payload"
import { cache } from "react"

import { verdictsNow } from "@/lib/data/verdicts"
import { HIDDEN_PRODUCTS } from "@/lib/field-address"
import { inList } from "@/lib/told"

import type { ServerCellProps } from "./server-cell"

/** The verdicts that one drawing of the list shows, asked for once, however many rows it has. */
const verdictsOfList = cache((payload: Payload) => verdictsNow({ payload }))

/** In the list of products, whether shoppers see each one now (CAT-13). A hidden one leads to what it still needs. */
export async function VerdictCell({ payload, rowData }: ServerCellProps) {
  if (!rowData) return null
  const id = Number(rowData["id"])
  const verdict = (await verdictsOfList(payload)).get(id)
  const words = inList(verdict)
  if (verdict?.state !== "hidden") return words
  const { admin } = payload.config.routes
  return <Link href={`${admin}${HIDDEN_PRODUCTS}#product-${id}`}>{words}</Link>
}
