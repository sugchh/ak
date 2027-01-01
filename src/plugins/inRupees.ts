import type { CollectionConfig, NumberField, Plugin } from "payload"

import { IN_RUPEES } from "@/fields/amount"

import { mapFields } from "./map-fields"

/** The shop plugin's own field for an amount, as it names it: 1499.00, and ₹125,000.00 in a list. */
const PLUGINS = "@payloadcms/plugin-ecommerce/rsc#PriceInput"

/** Whether the store shows a number as an amount already, or the plugin does by its own part. */
function amountOf({ admin }: NumberField): "the store's" | "the plugin's" | null {
  const part = admin?.components?.Field
  if (part === IN_RUPEES.Field) return "the store's"
  return typeof part === "object" && part.path === PLUGINS ? "the plugin's" : null
}

/** The list view of these amounts, whose filters take rupees too. */
function withRupeesInFilters(admin: CollectionConfig["admin"], amounts: string[]) {
  const views = admin?.components?.views
  const Component = {
    path: "@/components/admin/rupees-list#RupeesList",
    clientProps: { amounts },
  }
  const list = { ...views?.list, Component }
  return { ...admin, components: { ...admin?.components, views: { ...views, list } } }
}

/**
 * Shows the amounts of the shop plugin's carts, orders and payments as the store shows every other: in rupees with
 * Indian grouping (CAT-4). The store works each of them out, so none has a limit of its own here, as a price that
 * somebody types has. Each list with an amount of either kind takes rupees in its filters. It stands after the shop
 * plugin.
 */
export const inRupeesPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => {
    const amounts: string[] = []
    const fields = mapFields(collection.fields, (field, path, inside) => {
      const whose = field.type === "number" ? amountOf(field) : null
      if (whose !== null) amounts.push(path)
      return field.type === "number" && whose === "the plugin's"
        ? { ...field, admin: { ...field.admin, components: IN_RUPEES } }
        : inside()
    })
    if (amounts.length === 0) return collection
    return { ...collection, fields, admin: withRupeesInFilters(collection.admin, amounts) }
  }),
})
