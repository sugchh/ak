import type { Field } from "payload"

/** A field, where it stands, and what the form says under it or under the list that it is a row of. */
export type Found = Readonly<{ path: string; field: Field; says: string }>

const saysOf = (field: Field) => {
  const description = field.admin && "description" in field.admin && field.admin.description
  return typeof description === "string" ? description : ""
}

/**
 * Every field inside these, in the order of the form: those of a row, a tab, a group, a list and a part of a page too.
 * Its path names each of them that has a name, after `over`.
 */
export function fieldsIn(fields: readonly Field[], over = "", above = ""): Found[] {
  const join = (name: string | undefined) => [over, name].filter(Boolean).join(".")
  return fields.flatMap((field): Found[] => {
    if (field.type === "tabs")
      return field.tabs.flatMap((tab) =>
        fieldsIn(tab.fields, join("name" in tab ? tab.name : undefined), above)
      )
    const path = join("name" in field ? field.name : undefined)
    const says = saysOf(field)
    const found = { path, field, says: says || above }
    const below = `${above} ${says}`.trim()
    if (field.type === "blocks")
      return [
        found,
        ...field.blocks.flatMap((block) => fieldsIn(block.fields, `${path}.${block.slug}`, below)),
      ]
    return "fields" in field ? [found, ...fieldsIn(field.fields, path, below)] : [found]
  })
}
