import { fieldsAt } from "@/lib/refused-fields"
import { isObject } from "@/utilities/is-object"

// What the store answers as a form of the admin panel asks about its fields, a moment after each change and after each
// save (components/admin/panel-guard.tsx). Meanwhile the person goes on, and Payload takes an answer as if nothing had
// changed since the question.

const rowsIn = (field: unknown): readonly unknown[] =>
  isObject(field) && Array.isArray(field["rows"]) ? field["rows"] : []

/**
 * The answer, without what it says of a row being closed where the form has that row. It only repeats how the row stood
 * as the form asked, and would close one again that was opened while the answer was on its way.
 */
export function withoutFolds(asked: unknown, answer: unknown): unknown {
  if (!isObject(asked) || !isObject(answer) || !isObject(answer["state"])) return answer
  const withoutThem = ([path, field]: [string, unknown]): [string, unknown] => {
    if (!isObject(field) || !Array.isArray(field["rows"])) return [path, field]
    const has = new Set(rowsIn(asked[path]).map((row) => (isObject(row) ? row["id"] : undefined)))
    const rows = rowsIn(field).map((row) => {
      if (!isObject(row) || !has.has(row["id"])) return row
      const { collapsed: _, ...own } = row
      return own
    })
    return [path, { ...field, rows }]
  }
  return { ...answer, state: Object.fromEntries(Object.entries(answer["state"]).map(withoutThem)) }
}

/** The name of the field that has a form ask again. No list has one of that name, and nothing saves it. */
export const AGAIN = "askAgain"

/** What a field holds, and which rows, in one word. A form leaves a file out of its question. */
const heldBy = (field: unknown) =>
  JSON.stringify(
    [
      isObject(field) ? field["value"] : undefined,
      rowsIn(field).map((row) => isObject(row) && row["id"]),
    ],
    (_, value: unknown) => (value instanceof File ? undefined : value)
  )
/** Whether somebody has changed a form since it asked the store. */
export const hasChanged = (
  asked: Readonly<Record<string, unknown>>,
  now: Readonly<Record<string, unknown>>
) => Object.keys(now).some((path) => path !== AGAIN && heldBy(now[path]) !== heldBy(asked[path]))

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
