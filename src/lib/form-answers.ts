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
