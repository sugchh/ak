import {
  createLocalReq,
  type FlattenedField,
  type LabelFunction,
  type Payload,
  type PayloadRequest,
  type SanitizedCollectionConfig,
  type StaticLabel,
} from "payload"
import { formatAdminURL } from "payload/shared"
import { cache } from "react"

import { photographsIn, takesPhotographs } from "@/lib/photographs/uses"

/** One place that shows a photograph: a document or a setting, by its name and where the admin panel edits it. */
export type Use = Readonly<{ kind: string; name: string; href: string }>

/** A file that someone typed or pasted the address of, as a link may have it. */
const TYPED = /\/api\/media\/file\/([^"'?#\\\s]+)/g
const namesTyped = (data: unknown) =>
  [...JSON.stringify(data).matchAll(TYPED)].flatMap(([, name]) => {
    try {
      return name ? [decodeURIComponent(name)] : []
    } catch {
      return []
    }
  })

/** What a document is called in the admin panel. */
function nameOf(doc: object & { id: number | string }, { admin }: SanitizedCollectionConfig) {
  const title = Object.entries(doc).find(([field]) => field === admin.useAsTitle)?.[1]
  return typeof title === "string" && title.trim() ? title : `Number ${doc.id}`
}
/** A label of Payload's config, which a plugin may write in several languages. */
const wordsOf = (label: LabelFunction | StaticLabel | undefined, { i18n, t }: PayloadRequest) =>
  typeof label === "function" ? label({ i18n, t }) : typeof label === "string" ? label : undefined

type Holder = Readonly<{ data: object; fields: readonly FlattenedField[]; use: Use }>
/** As shoppers see a document or a setting, and as its newest draft is, where it keeps drafts. */
const statesOf = (versions: Readonly<{ drafts?: unknown }> | undefined) =>
  versions?.drafts ? [false, true] : [false]

const formOf = ({ config }: Payload, path: `/${string}`) =>
  formatAdminURL({ adminRoute: config.routes.admin, path })

/** Everything in the store that can hold a photograph, or an address of one. */
async function* holders(payload: Payload, req: PayloadRequest): AsyncGenerator<Holder> {
  for (const { config } of Object.values(payload.collections)) {
    const { slug, flattenedFields: fields, trash, versions } = config
    // Payload keeps lists of its own, such as who has a document open.
    if (slug.startsWith("payload-") || !takesPhotographs(fields)) continue
    for (const draft of statesOf(versions)) {
      const all = { collection: slug, depth: 0, draft, pagination: false, req, trash }
      for (const data of (await payload.find(all)).docs) {
        const href = formOf(payload, `/collections/${slug}/${data.id}`)
        const kind = wordsOf(config.labels.singular, req) ?? slug
        yield { data, fields, use: { kind, name: nameOf(data, config), href } }
      }
    }
  }
  for (const { slug, flattenedFields: fields, label, versions } of payload.globals.config) {
    const href = formOf(payload, `/globals/${slug}`)
    for (const draft of statesOf(versions)) {
      const data = await payload.findGlobal({ slug, depth: 0, draft, req })
      yield { data, fields, use: { kind: "Settings", name: wordsOf(label, req) ?? slug, href } }
    }
  }
}

/**
 * Every photograph of the store by its number, with the places that use it: none of them for one that nothing uses
 * (CAT-58). It reads all that can hold one, so a page of the admin panel asks for it once.
 */
export const readPhotographUses = cache(async (payload: Payload) => {
  const req = await createLocalReq({}, payload)
  const { docs: photographs } = await payload.find({
    collection: "media",
    depth: 0,
    pagination: false,
    req,
    select: { filename: true, sizes: true },
  })
  const uses = new Map(photographs.map(({ id }) => [id, new Map<string, Use>()]))
  const byName = new Map<string, number>()
  for (const { id, filename, sizes } of photographs)
    for (const name of [filename, sizes?.small?.filename]) if (name) byName.set(name, id)

  for await (const { data, fields, use } of holders(payload, req)) {
    const typed = namesTyped(data).map((name) => byName.get(name))
    for (const id of [...photographsIn(fields, data, req), ...typed])
      // Each photograph holds its own address, which is no use of it.
      if (id !== undefined && use.href !== formOf(payload, `/collections/media/${id}`))
        uses.get(id)?.set(use.href, use)
  }
  return new Map([...uses].map(([id, places]) => [id, [...places.values()]]))
})
