import { sql } from "@payloadcms/db-postgres"
import type {
  CollectionSlug,
  DataFromCollectionSlug,
  Payload,
  PayloadRequest,
  Where,
} from "payload"

import { withImages } from "@/lib/photographs/gone"
import { verdictOf, type Reason, type Verdict } from "@/lib/verdict"
import type { Product, Variant } from "@/payload-types"

import { postgresOf, tableOf, transactionOf } from "./postgres"
import { refusedToPublish } from "./refused"

// What lib/verdict.ts says of each product as the store holds it now. It is worked out at a read and kept in no table,
// since a good half of what decides it changes without a save of the product: the words of a photograph, a price of an
// option, a craft that is deleted, or a count that an order takes off in the database itself.
//
// To judge some hundreds of products takes a tenth of a second, too long for each part of each page. So the store
// remembers what it found, with the state of the tables that it found it in. Postgres gives each row a new version
// whenever anything changes it, by any way at all. One question for every version asks whether anything has changed
// since, in a few milliseconds, and the verdicts stand only while nothing has (docs/adr/0009).

/** The lists that a verdict is read from. */
const LISTS = [
  "products",
  "variants",
  "variantOptions",
  "variantTypes",
  "media",
  "crafts",
  "itemTypes",
  "materials",
  "makingMethods",
] as const satisfies readonly CollectionSlug[]

/** What is published and not in the trash, of a list that has one. */
export const PUBLISHED: Where = {
  and: [{ _status: { equals: "published" } }, { deletedAt: { exists: false } }],
}

/** The verdict on each published product, by its number. */
type Verdicts = ReadonlyMap<number, Verdict>
/** Whoever asks, and the change to the database that they ask in, if they are in one. */
type Asker = Pick<PayloadRequest, "payload"> & Partial<Pick<PayloadRequest, "transactionID">>
type Transaction = string | number | undefined

/** The tables of those lists: each has one of its own, and one for each of its fields that holds several things. */
function tablesOf(payload: Payload): string[] {
  const own = LISTS.map(tableOf)
  return Object.keys(postgresOf(payload).tables).filter((table) =>
    own.some((name) => table === name || table.startsWith(`${name}_`))
  )
}

/**
 * The state of those tables, as one word: the sum of every version of a row that whoever asks can see. A version is
 * named by the change that wrote it and by its place, so whatever is added, changed or taken away gives another sum.
 */
async function stateOf(payload: Payload, transaction: Transaction): Promise<string> {
  const sums = tablesOf(payload).map(
    (table) =>
      sql`(select sum(hashtextextended(concat_ws(' ', xmin, ctid), 0)) from ${sql.identifier(table)})`
  )
  const asked = sql`select concat_ws(' ', ${sql.join(
    sums.map((sum) => sql`coalesce(${sum}, 0)`),
    sql`, `
  )}) as state`
  const db = (await transactionOf(payload, transaction)) ?? postgresOf(payload).drizzle
  const [row] = (await db.execute<{ state: string }>(asked)).rows
  if (!row) throw new Error("Postgres didn’t say how the products stand")
  return row.state
}

/** What stands in the place of a number: the thing itself, or the bare number of one that is gone. */
const filled = <Thing, Kept>(things: ReadonlyMap<number, Thing>, kept: Kept) =>
  typeof kept === "number" ? (things.get(kept) ?? kept) : kept

/** The products with all that they are chosen from, as verdictOf() takes one. */
async function filledIn(payload: Payload, products: Product[], transactionID: Transaction) {
  const req = transactionID === undefined ? {} : { transactionID }
  const read = async <List extends (typeof LISTS)[number]>(collection: List, where: Where = {}) => {
    const { trash } = payload.collections[collection].config
    const { docs } = await payload.db.find<DataFromCollectionSlug<List>>({
      collection,
      limit: 0,
      pagination: false,
      req,
      sort: "id",
      where: trash ? { and: [where, { deletedAt: { exists: false } }] } : where,
    })
    return new Map(docs.map((doc) => [doc.id, doc]))
  }
  const used = products.flatMap(({ photographs }) => (photographs ?? []).map(({ image }) => image))
  // One after the other: they share the connection of a transaction, which takes one question at a time.
  const options = await read("variants", { product: { in: products.map(({ id }) => id) } })
  const values = await read("variantOptions")
  const kinds = await read("variantTypes")
  const photographs = await read("media", {
    id: { in: used.filter((image) => typeof image === "number") },
  })
  const crafts = await read("crafts")
  const itemTypes = await read("itemTypes")
  const materials = await read("materials")
  const methods = await read("makingMethods")
  const optionsOf = new Map<unknown, Variant[]>()
  for (const option of options.values()) {
    const whole = { ...option, options: option.options.map((value) => filled(values, value)) }
    optionsOf.set(option.product, [...(optionsOf.get(option.product) ?? []), whole])
  }
  return products.map((product): Product => ({
    ...product,
    photographs: withImages(product.photographs ?? []).map((row) => ({
      ...row,
      image: filled(photographs, row.image),
    })),
    materials: (product.materials ?? []).map((material) => filled(materials, material)),
    makingMethod: filled(methods, product.makingMethod) ?? null,
    craft: filled(crafts, product.craft) ?? null,
    itemType: filled(itemTypes, product.itemType) ?? null,
    variantTypes: (product.variantTypes ?? []).map((kind) => filled(kinds, kind)),
    variants: { docs: optionsOf.get(product.id) ?? [] },
  }))
}

/** Reads every published product, and judges it. */
async function judgeAll(payload: Payload, transactionID: Transaction): Promise<Verdicts> {
  const { docs } = await payload.db.find<Product>({
    collection: "products",
    limit: 0,
    pagination: false,
    req: transactionID === undefined ? {} : { transactionID },
    // They are read beside it, every one of them.
    select: { variants: false },
    where: PUBLISHED,
  })
  const products = await filledIn(payload, docs, transactionID)
  return new Map(products.map((product) => [product.id, verdictOf(product)]))
}

/** What was found, with the state that it is true of: both are of one moment. */
type Kept = Readonly<{ state: string; verdicts: Verdicts }>
let kept: Kept | null = null
/** A reading that is under way, for whoever else asks meanwhile. */
let reading: Promise<Kept> | null = null

/** Reads the state and every published product at one moment, by one connection to the database. */
async function readAll(payload: Payload): Promise<Kept> {
  const transactionID = await payload.db.beginTransaction({
    accessMode: "read only",
    isolationLevel: "repeatable read",
  })
  if (transactionID === null) throw new Error("Postgres gave no moment to read the products at")
  try {
    const state = await stateOf(payload, transactionID)
    return { state, verdicts: await judgeAll(payload, transactionID) }
  } finally {
    await payload.db.commitTransaction(transactionID)
  }
}

/** The verdict on every published product, as the store stands when it is asked. */
export async function verdictsNow({ payload, transactionID }: Asker): Promise<Verdicts> {
  const own = (await transactionID) ?? undefined
  const state = await stateOf(payload, own)
  if (kept?.state === state) return kept.verdicts
  // A change sees what it has done so far, and nobody else does yet. It keeps its one connection, and asks for no other.
  if (own !== undefined) return judgeAll(payload, own)
  // One that is under way may have begun before the last change. It answers this question too if it found this state.
  const shared = await reading
  if (shared?.state === state) return shared.verdicts
  const mine = readAll(payload)
  reading = mine
  try {
    kept = await mine
    return kept.verdicts
  } finally {
    if (reading === mine) reading = null
  }
}

/** The published products that shoppers see now, by their numbers. */
export async function shownProducts(asker: Asker): Promise<number[]> {
  return [...(await verdictsNow(asker))].flatMap(([id, { state }]) => (state === "shown" ? id : []))
}

/**
 * What a shopper finds in a list, as a condition. Whoever runs the store reads a draft too, and a product that is hidden,
 * and where a link or an address leads is for shoppers, whoever asks.
 */
export const seenByShoppers = async (asker: Asker, list: "pages" | "products"): Promise<Where> =>
  list === "products"
    ? { and: [PUBLISHED, { id: { in: await shownProducts(asker) } }] }
    : { _status: { equals: "published" } }

/** A product as its form holds it, with all that it is chosen from, and the verdict on it. */
type Newest = Readonly<{ product: Product; verdict: Verdict }>

/**
 * A product in its newest version, which is a draft until it is published, and the verdict on that. A draft also needs
 * whatever Publish would refuse it for. It is null when the store holds no product of that number.
 */
export async function newestOf(req: PayloadRequest, id: number): Promise<Newest | null> {
  const newest = await req.payload.findByID({
    collection: "products",
    id,
    depth: 0,
    disableErrors: true,
    draft: true,
    req,
    trash: true,
  })
  if (!newest) return null
  const [product] = await filledIn(req.payload, [newest], (await req.transactionID) ?? undefined)
  if (!product) return null
  const verdict = verdictOf(product)
  if (verdict.state !== "draft") return { product, verdict }
  // The verdict has words of its own for most of them.
  const named = new Set(verdict.needs.map(({ at }) => `${at.list}.${at.path}`))
  const refused = (await refusedToPublish(req, "products", newest)).flatMap(
    ({ path, message }): Reason[] =>
      named.has(`products.${path}`) ? [] : [{ at: { list: "products", id, path }, says: message }]
  )
  return { product, verdict: { ...verdict, needs: [...verdict.needs, ...refused] } }
}
