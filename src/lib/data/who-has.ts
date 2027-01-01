import type { CollectionSlug, DataFromCollectionSlug, PayloadRequest, WhereField } from "payload"

import { numberOf } from "@/utilities/number-of"

/** A document of a list as it has something: as it was published, or as its newest version is. */
type Has<List extends CollectionSlug> = Readonly<{
  id: number
  doc: DataFromCollectionSlug<List>
  isPublished: boolean
}>

/**
 * The documents of a list that have this in this field, in every state that somebody can find them in: published, and
 * as a newer draft, in the trash or not. One that is both comes twice, the published one first. What a draft was first
 * saved with, and has no more, stays in the list's own table and counts for nothing. A list without drafts has what it
 * holds published.
 */
export async function whoHas<List extends CollectionSlug>(
  req: PayloadRequest,
  list: List,
  field: string,
  is: WhereField
): Promise<Has<List>[]> {
  const asked = { collection: list, depth: 0, pagination: false, req, trash: true } as const
  const { versions } = req.payload.collections[list].config
  const hasDrafts = Boolean(versions && versions.drafts)
  const published = await req.payload.find({
    ...asked,
    where: { and: [{ [field]: is }, ...(hasDrafts ? [{ _status: { equals: "published" } }] : [])] },
  })
  const found = published.docs.map((doc) => ({ id: doc.id, doc, isPublished: true }))
  if (!hasDrafts) return found.flatMap(numbered)
  const newest = await req.payload.findVersions({
    ...asked,
    where: { and: [{ latest: { equals: true } }, { [`version.${field}`]: is }] },
  })
  return [
    ...found,
    ...newest.docs.map(({ parent, version: doc }) => ({ id: parent, doc, isPublished: false })),
  ].flatMap(numbered)
}

/** Postgres gives each document a number, and Payload's types allow for other databases. */
const numbered = <Found extends { id: number | string }>(found: Found) => {
  const id = numberOf(found.id)
  return id === undefined ? [] : [{ ...found, id }]
}
