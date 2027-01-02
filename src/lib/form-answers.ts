import { fieldsAt } from "@/lib/refused-fields"
import { isObject } from "@/utilities/is-object"

// What the store answers as a form of the admin panel asks about its fields, a moment after each change and after each
// save (components/admin/panel-guard.tsx). Meanwhile the person goes on, and Payload takes an answer as if nothing had
// changed since the question. So what it says of something that was changed since is left out here, and the form asks
// again.

type Fields = Readonly<Record<string, unknown>>

/** The name of the field that has a form ask again. No list has one of that name, and nothing saves it. */
export const AGAIN = "askAgain"

const rowsIn = (field: unknown): readonly unknown[] =>
  isObject(field) && Array.isArray(field["rows"]) ? field["rows"] : []
const idOf = (row: unknown) => (isObject(row) ? row["id"] : undefined)
/** Which rows a list holds, in one word. */
const rowsOf = (field: unknown) => JSON.stringify(rowsIn(field).map(idOf))
/** What a field holds, in one word. A form leaves a file out of its question. */
const heldBy = (field: unknown) =>
  JSON.stringify(
    [isObject(field) ? field["value"] : undefined, rowsOf(field)],
    (_, value: unknown) => (value instanceof File ? undefined : value)
  )

/** Whether somebody has changed a form since it asked the store. */
export const hasChanged = (asked: Fields, now: Fields) =>
  Object.keys(now).some((path) => path !== AGAIN && heldBy(now[path]) !== heldBy(asked[path]))

/**
 * The field of an answer, without what it says of a row being closed where the form has that row. It only repeats how the
 * row stood as the form asked, and would close one again that was opened meanwhile.
 */
function withoutFolds(field: unknown, asked: unknown) {
  if (!isObject(field) || !Array.isArray(field["rows"])) return field
  const has = new Set(rowsIn(asked).map(idOf))
  const rows = rowsIn(field).map((row) => {
    if (!isObject(row) || !has.has(row["id"])) return row
    const { collapsed: _, ...own } = row
    return own
  })
  return { ...field, rows }
}

/**
 * What an answer says of a form as it is now: nothing of a field that was changed since the form asked, nor of any row in
 * a list whose rows were. Payload would put back what the field held, and take a row for the one that stood in its place.
 */
export function ofNow(answer: unknown, asked: unknown, now: Fields | undefined): unknown {
  if (!isObject(asked) || !isObject(answer) || !isObject(answer["state"])) return answer
  const form = now ?? asked
  const lists = Object.keys(form).filter((path) => rowsOf(form[path]) !== rowsOf(asked[path]))
  const isOfNow = ([path]: [string, unknown]) =>
    heldBy(form[path]) === heldBy(asked[path]) && !lists.some((list) => path.startsWith(`${list}.`))
  const state = Object.entries(answer["state"])
    .filter(isOfNow)
    .map(([path, field]): [string, unknown] => [path, withoutFolds(field, asked[path])])
  return { ...answer, state: Object.fromEntries(state) }
}

/** What has each open form ask again, by the address of what it saves. */
const asking = new Map<string, () => void>()
export function onAskAgain(address: string, askAgain: () => void) {
  asking.set(address, askAgain)
  return () => void asking.delete(address)
}

/**
 * Has a form ask again once it has taken an answer in, if it has changed since it asked. Payload takes the answer for one
 * about the form as it is by then, and would ask nothing more until the next change: a field that was mended would keep
 * its mark, and a row that was added would stay empty.
 */
export function askForTheRest(address: string, asked: unknown) {
  const now = fieldsAt(address)
  if (now && isObject(asked) && hasChanged(asked, now))
    // The form takes the answer in before any timer runs.
    setTimeout(() => asking.get(address)?.())
}
