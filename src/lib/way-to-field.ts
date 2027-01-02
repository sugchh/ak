import { isObject } from "@/utilities/is-object"

/**
 * A field of one of Payload's forms, or what holds fields: a tab, a row, a group, a list, a part of a page. Payload's
 * own types of them differ on the server and in the browser, and both have these.
 */
export type Held = Readonly<{
  type?: string
  name?: string | undefined
  label?: unknown
  labels?: unknown
  slug?: string
  fields?: readonly Held[]
  tabs?: readonly Held[]
  blocks?: readonly Held[]
}>

/** One step on the way down to a field. `row` is which row of a list it goes through, and `part` what that row is. */
type Step = Readonly<{ held: Held; row?: Readonly<{ place: number; part: Held }> }>

/** What the form holds at a path, such as the kind of a part of a page. */
type ValueAt = (path: string) => unknown
const nothing: ValueAt = () => undefined

/**
 * What holds a field, from the outside in, and the field itself at the end, or null where the form has none. Which
 * fields a part of a page has, only its form knows: without what it holds, the way ends where the parts stand.
 */
export function wayTo(
  fields: readonly Held[],
  path: string,
  at: ValueAt = nothing,
  over = ""
): readonly Step[] | null {
  const [first = "", ...rest] = path.split(".")
  for (const held of fields) {
    // A tab or a group with a name is a part of the path, and a row isn't.
    if (held.name && held.name !== first) continue
    if (held.name && rest.length === 0) {
      // A tab is no field that somebody fills in, whatever its name.
      return held.type ? [{ held }] : null
    }
    if (held.type === "array" || held.type === "blocks") {
      const [place = "", ...below] = rest
      const under = `${over}${first}.${place}.`
      const part =
        held.type === "array"
          ? held
          : held.blocks?.find(({ slug }) => slug === at(`${under}blockType`))
      if (!part) return [{ held }]
      const step = { held, row: { place: Number(place), part } }
      if (below.length === 0) return [step]
      const inside = wayTo(part.fields ?? [], below.join("."), at, under)
      return inside && [step, ...inside]
    }
    const inside = held.name
      ? wayTo(held.tabs ?? held.fields ?? [], rest.join("."), at, `${over}${held.name}.`)
      : wayTo(held.tabs ?? held.fields ?? [], path, at, over)
    if (inside) return [{ held }, ...inside]
  }
  return null
}

/** The words of a label, or none where there are none in a form's language. */
type WordsOf = (label: unknown) => string

/** What the form calls one row of a list, or one part of a page: "Measurement 1". */
function nameOfRow({ held, row }: Required<Step>, wordsOf: WordsOf) {
  const { labels } = row.part
  const singular = wordsOf(isObject(labels) ? labels["singular"] : undefined)
  return `${singular || wordsOf(held.label) || held.name} ${row.place + 1}`
}

/** What the form calls each step of the way, from the outside in, but for what has no name there, such as a row. */
export const namesOnWay = (way: readonly Step[], wordsOf: WordsOf): string[] =>
  way.flatMap((step, index) => {
    const { held, row } = step
    if (row) return [nameOfRow({ held, row }, wordsOf)]
    return wordsOf(held.label) || (index === way.length - 1 ? (held.name ?? []) : [])
  })

/** The names as they stand in a line: "Content › Band of words 1 › Heading". */
export const inLine = (names: readonly string[]) => names.join(" › ")
