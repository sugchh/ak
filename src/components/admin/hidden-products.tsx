import { Gutter, Link, SetStepNav } from "@payloadcms/ui"
import { notFound } from "next/navigation"
import type { AdminViewServerProps } from "payload"

import { checkRole } from "@/access/utilities"
import { namesIn } from "@/lib/data/told"
import { verdictsNow } from "@/lib/data/verdicts"
import { fieldAddress } from "@/lib/field-address"

import "./verdict.css"

/**
 * Every published product that shoppers can't see, each with what it still needs, and a link that opens the field in
 * its form (CAT-13). It is worked out at each visit, as the store's own pages are.
 */
export async function HiddenProducts({ initPageResult: { req } }: AdminViewServerProps) {
  const { payload, user } = req
  if (!checkRole(["admin"], user)) notFound()
  const hidden = new Map(
    [...(await verdictsNow(req))].filter(([, { state }]) => state === "hidden")
  )
  const { docs } = await payload.find({
    collection: "products",
    depth: 0,
    pagination: false,
    req,
    select: { title: true },
    sort: "-createdAt",
    where: { id: { in: [...hidden.keys()] } },
  })
  const { admin } = payload.config.routes
  const list = `${admin}/collections/products`
  const name = namesIn(req)
  return (
    <Gutter className="hidden-products">
      <SetStepNav nav={[{ label: "Products", url: list }, { label: "Hidden from the store" }]} />
      <h1>Hidden from the store</h1>
      <p>
        {docs.length === 0
          ? "Shoppers can see every product that is published."
          : "These products are published, and shoppers can’t see them. Each says what it still needs: a press on it opens the field."}
      </p>
      <ul className="hidden-products__all">
        {docs.map(({ id, title }) => (
          <li key={id} id={`product-${id}`} className="verdict">
            <h2>
              <Link href={`${list}/${id}`}>{title}</Link>
            </h2>
            <ul className="verdict__reasons">
              {(hidden.get(id)?.needs ?? []).map(name).map(({ of, label, where, says, at }) => (
                <li key={`${at.list} ${at.id} ${at.path} ${says}`}>
                  <Link href={fieldAddress(admin, at)}>
                    <span>
                      {of && `${of}, `}
                      <strong>{label}</strong>: {says}
                    </span>
                    {where && <span className="verdict__where">{where}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Gutter>
  )
}
