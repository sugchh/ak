/**
 * A field of one of Payload's forms, or what holds fields: a tab, a row, a group, a list. Payload's own types of them
 * differ on the server and in the browser, and both have these.
 */
export type Held = Readonly<{
  type?: string
  name?: string | undefined
  label?: unknown
  fields?: readonly Held[]
  tabs?: readonly Held[]
}>

/** What holds a field, from the outside in, and the field itself at the end, or null where the form has none. */
export function wayTo(fields: readonly Held[], path: string): readonly Held[] | null {
  const [first, ...rest] = path.split(".")
  for (const field of fields) {
    const inner = field.tabs ?? field.fields ?? []
    // A tab or a group with a name is a part of the path, and a row isn't. A list has the number of a row after it.
    const isNamed = Boolean(field.name)
    if (isNamed && field.name !== first) continue
    const left = (field.type === "array" ? rest.slice(1) : rest).join(".")
    // A tab is no field that somebody fills in, whatever its name.
    if (isNamed && left === "") return rest.length === 0 && field.type ? [field] : null
    // Which fields a block has, only its form knows. They stand where the blocks do.
    if (isNamed && field.type === "blocks") return [field]
    const inside = wayTo(inner, isNamed ? left : path)
    if (inside) return [field, ...inside]
  }
  return null
}
