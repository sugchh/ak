// @vitest-environment node
import type { CollectionConfig, Config, Field, Plugin } from "payload"
import { expect, it } from "vitest"

import { amount, IN_RUPEES } from "@/fields/amount"

import { inRupeesPlugin } from "./inRupees"
import { recordChangesPlugin, recordedFieldsOf } from "./recordChanges"

// The rules that each plugin holds by itself reach a field wherever it stands, also where no list of the store has one
// yet. src/editing-rules.test.ts holds them for the store's own lists.

const PLUGINS = "@payloadcms/plugin-ecommerce/rsc#PriceInput"
const total: Field = {
  name: "total",
  type: "number",
  admin: { components: { Field: { path: PLUGINS } } },
}
const fee = amount({ name: "fee", label: "Fee", description: "Shown nowhere." })
const places = (field: Field): CollectionConfig => ({
  slug: "places",
  fields: [
    { type: "row", fields: [field] },
    {
      name: "group",
      type: "group",
      fields: [{ type: "collapsible", label: "In", fields: [field] }],
    },
    {
      type: "tabs",
      tabs: [
        { label: "Unnamed", fields: [{ ...field, name: "inTab" } as Field] },
        { name: "tab", fields: [field] },
      ],
    },
    { name: "rows", type: "array", fields: [field] },
    { name: "parts", type: "blocks", blocks: [{ slug: "part", fields: [field] }] },
    { name: "title", type: "text" },
  ],
})
const after = (plugin: Plugin, field: Field) =>
  (plugin({ collections: [places(field)] } as unknown as Config) as Config).collections![0]!

it("an amount of the shop plugin's is shown in rupees in a row, a group, a tab, a list and a block", () => {
  const changed = JSON.stringify(after(inRupeesPlugin, total))
  expect(changed).not.toContain(PLUGINS)
  expect(changed.split(JSON.stringify(IN_RUPEES))).toHaveLength(7)
})

it("who changed an amount is recorded there too, and a list or a part as one", () => {
  const collection = after(recordChangesPlugin, fee)
  expect(recordedFieldsOf({ collections: [collection], globals: [] } as never, "places")).toEqual([
    "fee",
    "group.fee",
    "inTab",
    "tab.fee",
    "rows",
    "parts",
  ])
  expect(JSON.stringify(collection).split("last-change")).toHaveLength(7)
})
