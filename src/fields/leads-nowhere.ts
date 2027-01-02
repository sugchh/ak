import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import { HERE, safeAddress } from "@/lib/address"
import { pagesAmong } from "@/lib/data/answered"
import { addressOfLink, type LinkField } from "@/lib/link-address"
import { inSmallLetters } from "@/lib/small-letters"
import { isObject } from "@/utilities/is-object"
import { numberOf } from "@/utilities/number-of"

// Whether a link of a page leads somewhere, as a shopper would find it on the day that the page is published (CAT-67).

/** The document that holds the link. It is about to be there itself. */
export type Holder = Readonly<{
  req: PayloadRequest
  path: string | null
  id: number | string | undefined
}>

const UNPUBLISHED = "that page isn’t published"
/** Until ticket #18 builds the home, "/" leads to About (next.config.ts). */
const HOME = new Map([["/", "/about"]])

/** What is wrong with a typed address of this store, or null. Another site's can't be known. */
async function problemAt(typed: string | null | undefined, { req, path: own }: Holder) {
  const address = safeAddress(typed)
  if (!address?.startsWith("/")) return null
  const file = new URL(address, HERE).pathname.replace(/(?<=.)\/$/, "")
  const path = inSmallLetters(file)
  const page = HOME.get(path) ?? path
  // A page of the store that is published for the first time may lead to itself.
  const answered = await pagesAmong({ payload: req.payload, req }, [page])
  return answered.has(page) || page === own ? null : `the store has no page at ${path}`
}

/** What was chosen: one of a list that the store has, by its number. */
type Chosen = Readonly<{ list: CollectionSlug; id: number }>
function chosenIn(reference: unknown, { collections }: Payload): Chosen | null {
  if (!isObject(reference)) return null
  const isList = (slug: unknown): slug is CollectionSlug =>
    typeof slug === "string" && Object.hasOwn(collections, slug)
  const { relationTo: list, value } = reference
  const id = numberOf(value)
  return isList(list) && id !== undefined ? { list, id } : null
}

/** What is wrong with what was chosen, or null. The editor of a page's words checks none of it by itself. */
async function problemOf(reference: unknown, holder: Holder) {
  const { payload } = holder.req
  const chosen = chosenIn(reference, payload)
  if (!chosen) return UNPUBLISHED
  const { list, id } = chosen
  // Its own page is being published in this very save.
  if (list === "pages" && id === numberOf(holder.id)) return null
  const doc = await payload.findByID({
    collection: list,
    id,
    depth: 0,
    disableErrors: true,
    req: holder.req,
  })
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the document of that very list, and one of a list that no link may lead to has no address
  const whole = { relationTo: list, value: doc } as NonNullable<LinkField["reference"]>
  const address = doc && addressOfLink({ type: "reference", reference: whole })
  return address ? problemAt(address, holder) : UNPUBLISHED
}

/** What the form says of a link that leads nowhere, by the words that stand on it, or null. */
export async function linkProblem(
  words: string,
  to: Readonly<{ url: unknown } | { reference: unknown }>,
  holder: Holder
): Promise<string | null> {
  const problem =
    "reference" in to
      ? await problemOf(to.reference, holder)
      : await problemAt(typeof to.url === "string" ? to.url : null, holder)
  return problem && `“${words.trim() || "A link without words"}” leads nowhere: ${problem}.`
}
