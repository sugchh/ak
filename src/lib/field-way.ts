import type { ClientField } from "payload"

import { isObject } from "@/utilities/deepMerge"

/** A row of a list in a form, which may be closed. */
export type Row = Readonly<{ path: string; at: number }>
/** What a field is called in the form, and what has to be open for it to show. */
export type Way = Readonly<{ name: string; tabs: readonly string[]; rows: readonly Row[] }>

/** What the form holds at a path, such as the kind of a block. */
type ValueAt = (path: string) => unknown

const labelOf = (thing: unknown, fallback: string) => {
  const label = isObject(thing) ? thing["label"] : undefined
  return typeof label === "string" && label ? label : fallback
}
/** The name of one row of a list. */
const singularOf = (thing: unknown, fallback: string) => {
  const labels = isObject(thing) ? thing["labels"] : undefined
  const singular = isObject(labels) ? labels["singular"] : undefined
  return typeof singular === "string" ? singular : fallback
}

type Step = Readonly<{ name?: string; tab?: string; row?: Row }>

/** The steps down to the field at the path that is left of it, of which `over` leads to these fields. */
function stepsTo(
  fields: readonly ClientField[],
  left: string[],
  over: string,
  at: ValueAt
): Step[] | null {
  const [name = "", ...rest] = left
  for (const field of fields) {
    if (field.type === "tabs") {
      for (const tab of field.tabs) {
        const own = "name" in tab ? tab.name : undefined
        if (own !== undefined && own !== name) continue
        const inside = own === undefined ? left : rest
        const steps = stepsTo(tab.fields, inside, own === undefined ? over : `${over}${own}.`, at)
        const label = labelOf(tab, own ?? "")
        if (steps) return [{ name: label, tab: label }, ...steps]
      }
      continue
    }
    if (!("name" in field) || !field.name) {
      const steps = "fields" in field ? stepsTo(field.fields, left, over, at) : null
      if (steps) return steps
      continue
    }
    if (field.name !== name) continue
    const path = `${over}${name}`
    if (rest.length === 0) return [{ name: labelOf(field, name) }]
    if (field.type === "group") return stepsTo(field.fields, rest, `${path}.`, at)
    if (field.type !== "array" && field.type !== "blocks") return [{ name: labelOf(field, name) }]
    const [place = "", ...below] = rest
    const block =
      field.type === "blocks"
        ? field.blocks.find(({ slug }) => slug === at(`${path}.${place}.blockType`))
        : undefined
    const inside = field.type === "array" ? field.fields : (block?.fields ?? [])
    const steps = below.length > 0 ? stepsTo(inside, below, `${path}.${place}.`, at) : []
    const called = `${singularOf(block ?? field, name)} ${Number(place) + 1}`
    return steps && [{ name: called, row: { path, at: Number(place) } }, ...steps]
  }
  return null
}

/** The way to the field at a path such as "layout.0.heading", through the config that the admin panel has. */
export function wayTo(fields: readonly ClientField[], path: string, at: ValueAt): Way | null {
  const steps = stepsTo(fields, path.split("."), "", at)
  return (
    steps && {
      name: steps.flatMap(({ name }) => name ?? []).join(" › "),
      tabs: steps.flatMap(({ tab }) => tab ?? []),
      rows: steps.flatMap(({ row }) => row ?? []),
    }
  )
}
