import { APIError, type CollectionBeforeOperationHook, type Plugin, type Where } from "payload"

import { startMany } from "@/lib/data/given"
import { isObject } from "@/utilities/is-object"

/** Whether it is a filter, whatever a script has sent: fields, each with what is asked of it, and groups of them. */
const isFilter = (asked: unknown): asked is Where =>
  isObject(asked) &&
  Object.entries(asked).every(([key, of]) =>
    /^(and|or)$/i.test(key) ? Array.isArray(of) && of.every(isFilter) : isObject(of)
  )

/** Whether a filter leaves anything out. Each text holds the empty one, so "like" and "contains" need some letters. */
const saysSomething = (where: Where): boolean =>
  Object.entries(where).some(([key, of]) => {
    if (!Array.isArray(of))
      return Object.entries(of).some(
        ([operator, value]) => value !== "" || !["like", "contains"].includes(operator)
      )
    // What one part of an "or" finds is found, whatever the others say.
    return key.toLowerCase() === "or"
      ? of.length > 0 && of.every(saysSomething)
      : of.some(saysSomething)
  })

const refusal = (words: string) => new APIError(words, 400, null, true)

// eslint-disable-next-line @typescript-eslint/no-deprecated -- one of the words that it may hold is, and not the two read here
const askOfMany: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  if (!("where" in args) || !args.where) return
  if (!isFilter(args.where))
    throw refusal("This is no filter. Ask for it as where[title][equals]=…")
  const isRead = operation !== "update" && operation !== "delete"
  if (!isRead && !saysSomething(args.where))
    throw refusal("This filter leaves nothing out, so it would find everything. Say what to find.")
  if (operation === "update") startMany(req)
}

/**
 * Holds what is asked of many documents of a list at once to what it says. Payload passes over the parts of a filter that
 * it can't read, and a change or a deletion by what is left would be one of the whole list. And it checks each document
 * before it writes the first, so the change is told what it has given to one of them already (lib/data/given.ts).
 */
export const manyAtOncePlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => ({
    ...collection,
    hooks: {
      ...collection.hooks,
      // First, since the others read the filter or wait for a turn.
      beforeOperation: [askOfMany, ...(collection.hooks?.beforeOperation ?? [])],
    },
  })),
})
