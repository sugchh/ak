import type { ClientField } from "payload"

import { isObject } from "@/utilities/deepMerge"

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

/** The names on the way down to the field at the path that is left of it, of which `over` leads to these fields. */
function namesTo(
  fields: readonly ClientField[],
  left: string[],
  over: string,
  at: ValueAt
): string[] | null {
  const [name = "", ...rest] = left
  for (const field of fields) {
    if (field.type === "tabs") {
      for (const tab of field.tabs) {
        const own = "name" in tab ? tab.name : undefined
        if (own !== undefined && own !== name) continue
        const inside = own === undefined ? left : rest
        const names = namesTo(tab.fields, inside, own === undefined ? over : `${over}${own}.`, at)
        if (names) return [labelOf(tab, own ?? ""), ...names]
      }
      continue
    }
    if (!("name" in field) || !field.name) {
      const names = "fields" in field ? namesTo(field.fields, left, over, at) : null
      if (names) return names
      continue
    }
    if (field.name !== name) continue
    const path = `${over}${name}`
    if (rest.length === 0) return [labelOf(field, name)]
    if (field.type === "group") return namesTo(field.fields, rest, `${path}.`, at)
    if (field.type !== "array" && field.type !== "blocks") return [labelOf(field, name)]
    const [place = "", ...below] = rest
    const block =
      field.type === "blocks"
        ? field.blocks.find(({ slug }) => slug === at(`${path}.${place}.blockType`))
        : undefined
    const inside = field.type === "array" ? field.fields : (block?.fields ?? [])
    const names = below.length > 0 ? namesTo(inside, below, `${path}.${place}.`, at) : []
    const called = `${singularOf(block ?? field, name)} ${Number(place) + 1}`
    return names && [called, ...names]
  }
  return null
}

/**
 * What the form calls the field at a path such as "layout.0.heading", with what holds it: "Content › Band of words 1 ›
 * Heading". It is null where the form has none there.
 */
export function nameOfField(fields: readonly ClientField[], path: string, at: ValueAt) {
  return namesTo(fields, path.split("."), "", at)?.join(" › ") ?? null
}
