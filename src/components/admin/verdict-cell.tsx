import { Link } from "@payloadcms/ui"
import type { DefaultServerCellComponentProps } from "payload"

import { HIDDEN_PRODUCTS } from "@/lib/field-address"
import { verdictsNow } from "@/lib/data/verdicts"
import { inList } from "@/lib/told"

/** In the list of products, whether shoppers see each one now (CAT-13). A hidden one leads to what it still needs. */
export async function VerdictCell({ payload, rowData }: DefaultServerCellComponentProps) {
  const id = Number(rowData["id"])
  const verdict = (await verdictsNow({ payload })).get(id)
  const words = inList(verdict)
  if (verdict?.state !== "hidden") return words
  const { admin } = payload.config.routes
  return <Link href={`${admin}${HIDDEN_PRODUCTS}#product-${id}`}>{words}</Link>
}
