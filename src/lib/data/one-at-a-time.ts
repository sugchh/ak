import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"
import type { PayloadRequest } from "payload"

// Payload reads a document, and then writes the whole of it back. So what stands between two changes that come at one
// moment is a lock in Postgres, which a change takes in its own transaction and gives back as that one ends.

type Statement = ReturnType<typeof sql>

/** What Postgres answers once a lock hasn't come in time. */
const NO_LOCK = "55P03"
/** Whether a change was given up because the one before it didn't end. */
export const isStillWaiting = (error: unknown): boolean =>
  error instanceof Error &&
  (("code" in error && error.code === NO_LOCK) || isStillWaiting(error.cause))

/**
 * Runs it in the change's own transaction, which Payload has opened. A change that waits keeps one of the store's ten
 * connections to the database. So it is refused after a while, which ends its transaction, or changes sent one upon
 * the other could keep them all.
 */
async function lock(req: PayloadRequest, statement: Statement) {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- payload.config.ts gives Postgres
  const { sessions } = req.payload.db as unknown as PostgresAdapter
  const transaction = sessions[String(await req.transactionID)]?.db
  await transaction?.execute(sql`set local lock_timeout = '3s'`)
  await transaction?.execute(statement)
}

/** Postgres counts the documents with such a number. What any other address names is for Payload to answer. */
const isNumber = (id: unknown) => /^\d{1,9}$/.test(String(id))

/** The name that Payload gives the table of a list, such as item_types. */
const tableOf = (slug: string) =>
  sql.identifier(
    slug.replaceAll("-", "_").replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
  )

const listOf = (slug: string) => sql`hashtext(${`list ${slug}`})`

/**
 * Has a change to a document of a list wait until the one before it is saved. Many such changes go on side by side, and
 * none beside a change to the list as a whole. That one is asked first, here and wherever a document is locked, or the
 * two could each hold what the other waits for.
 */
export async function waitForDocument(req: PayloadRequest, slug: string, id: unknown) {
  if (!isNumber(id)) return
  await lock(req, sql`select pg_advisory_xact_lock_shared(${listOf(slug)})`)
  await lock(req, sql`select id from ${tableOf(slug)} where id = ${Number(id)} for no key update`)
}

/**
 * The same for a change to many documents of a list, such as a bulk edit. Payload reads them all before it writes the
 * first, so whoever saves one of them meanwhile would lose it.
 */
export const waitForList = (req: PayloadRequest, slug: string) =>
  lock(req, sql`select pg_advisory_xact_lock(${listOf(slug)})`)

/** The same for a document that is about to go, which waits for each change that names it as well. */
export async function waitToDelete(req: PayloadRequest, slug: string, id: unknown) {
  if (isNumber(id))
    await lock(req, sql`select id from ${tableOf(slug)} where id = ${Number(id)} for update`)
}

/** The same for a setting, which has no row to lock before its first save. */
export const waitForSetting = (req: PayloadRequest, slug: string) =>
  lock(req, sql`select pg_advisory_xact_lock(hashtext(${`setting ${slug}`}))`)

/**
 * The same for a save that asks whether something else has a name already, such as a SKU or an address. No row says
 * that a name is free, so of two that ask for one name at one moment each would find it free.
 */
export const waitForNames = (req: PayloadRequest) =>
  lock(req, sql`select pg_advisory_xact_lock(hashtext('names'))`)
