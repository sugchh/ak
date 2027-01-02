// The tests' databases, on the server of docker-compose.yml's `test-postgres`.
import { drizzle } from "@payloadcms/db-postgres/drizzle/node-postgres"

import { POSTGRES } from "./settings.mjs"

/** The address of a database. Payload makes it when it first connects. */
export const addressOf = (name) => `${POSTGRES}/${name}`

/**
 * Runs that work with a database open, and closes it.
 * @template Answer
 * @param {string} name
 * @param {(pool: ReturnType<typeof drizzle>["$client"]) => Promise<Answer>} work
 */
export async function withDatabase(name, work) {
  const { $client: pool } = drizzle(addressOf(name))
  try {
    return await work(pool)
  } finally {
    await pool.end()
  }
}

/** The same with the server's own, for a question. */
const onServer = (work) =>
  withDatabase("postgres", (pool) => work((...query) => pool.query(...query)))

/** The databases whose name starts with that word. */
export const namesOfDatabases = (start) =>
  onServer(async (query) => {
    const { rows } = await query("select datname from pg_database where starts_with(datname, $1)", [
      start,
    ])
    return rows.map(({ datname }) => datname)
  })

/** Drops every database whose name starts with that word, whoever is still connected. */
export async function dropDatabases(start) {
  const names = await namesOfDatabases(start)
  await onServer(async (query) => {
    for (const name of names) await query(`drop database if exists "${name}" with (force)`)
  })
}
