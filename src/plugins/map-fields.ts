import type { Field } from "payload"

/**
 * What becomes of one field. `path` is what the field's own stand under, as a form names them, such as "parcel.grams":
 * of a row or a tab without a name, the path of what holds it. `inside` gives the same field with each one in it
 * changed, or the field itself where it holds none.
 */
type Change = (field: Field, path: string, inside: () => Field) => Field

const join = (over: string, name: string | undefined) => [over, name].filter(Boolean).join(".")

/**
 * The fields of a list or a setting, each changed wherever it stands: in a row, a tab, a group, a list or a block. So a
 * rule that a plugin holds for every field reaches one that a later step puts anywhere.
 */
export function mapFields(fields: readonly Field[], change: Change, over = ""): Field[] {
  return fields.map((field) => {
    const path = join(over, "name" in field ? field.name : undefined)
    const inside = (): Field => {
      if (field.type === "tabs") {
        const tabs = field.tabs.map((tab) => {
          const under = join(over, "name" in tab ? tab.name : undefined)
          return { ...tab, fields: mapFields(tab.fields, change, under) }
        })
        return { ...field, tabs }
      }
      if (field.type === "blocks") {
        const blocks = field.blocks.map((block) => ({
          ...block,
          fields: mapFields(block.fields, change, path),
        }))
        return { ...field, blocks }
      }
      return "fields" in field ? { ...field, fields: mapFields(field.fields, change, path) } : field
    }
    return change(field, path, inside)
  })
}
