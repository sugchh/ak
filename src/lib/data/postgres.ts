import type { PostgresAdapter } from "@payloadcms/db-postgres"
import type { Payload, PayloadRequest } from "payload"

// The way past Payload to Postgres itself, for what Payload has no question for: a lock, and the state of a table.

/** Payload's own adapter, with its tables and its connections. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- payload.config.ts gives Postgres
export const postgresOf = ({ db }: Payload) => db as unknown as PostgresAdapter

/** The change to the database that somebody is in, which a statement of theirs has to join; or undefined outside one. */
export async function transactionOf(
  payload: Payload,
  transaction: PayloadRequest["transactionID"]
) {
  return postgresOf(payload).sessions[String(await transaction)]?.db
}

/** The name that Payload gives the table of a list, such as item_types. */
export const tableOf = (slug: string) =>
  slug.replaceAll("-", "_").replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
