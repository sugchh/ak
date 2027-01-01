import type { Field, Plugin } from "payload"

import { IN_RUPEES } from "@/fields/amount"

/** The shop plugin's own field for an amount, as it names it: 1499.00, and ₹125,000.00 in a list. */
const PLUGINS = "@payloadcms/plugin-ecommerce/rsc#PriceInput"

/** Whether a field shows an amount by the plugin's own part. */
const isAmount = (field: Field) =>
  field.type === "number" &&
  typeof field.admin?.components?.Field === "object" &&
  field.admin.components.Field.path === PLUGINS

/** A field, and each one inside it, with every amount shown in rupees. */
function inRupees(field: Field): Field {
  if (field.type === "number" && isAmount(field))
    return { ...field, admin: { ...field.admin, components: IN_RUPEES } }
  if (field.type === "tabs")
    return {
      ...field,
      tabs: field.tabs.map((tab) => ({ ...tab, fields: tab.fields.map(inRupees) })),
    }
  return "fields" in field ? { ...field, fields: field.fields.map(inRupees) } : field
}

/**
 * Shows the amounts of the shop plugin's carts, orders and payments as the store shows every other: in rupees with
 * Indian grouping (CAT-4). It stands after that plugin. The store works each of them out, so none has a limit of its
 * own here, as a price that somebody types has.
 */
export const inRupeesPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => ({
    ...collection,
    fields: collection.fields.map(inRupees),
  })),
})
