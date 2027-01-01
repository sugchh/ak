import type { Field, NumberField, Plugin } from "payload"

import { IN_RUPEES } from "@/fields/amount"

import { mapFields } from "./map-fields"

/** The shop plugin's own field for an amount, as it names it: 1499.00, and ₹125,000.00 in a list. */
const PLUGINS = "@payloadcms/plugin-ecommerce/rsc#PriceInput"

/** Whether a field shows an amount by the plugin's own part. */
const isAmount = (field: Field): field is NumberField =>
  field.type === "number" &&
  typeof field.admin?.components?.Field === "object" &&
  field.admin.components.Field.path === PLUGINS

/**
 * Shows the amounts of the shop plugin's carts, orders and payments as the store shows every other: in rupees with
 * Indian grouping (CAT-4). It stands after that plugin. The store works each of them out, so none has a limit of its
 * own here, as a price that somebody types has.
 */
export const inRupeesPlugin: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) => ({
    ...collection,
    fields: mapFields(collection.fields, (field, _, inside) =>
      isAmount(field) ? { ...field, admin: { ...field.admin, components: IN_RUPEES } } : inside()
    ),
  })),
})
