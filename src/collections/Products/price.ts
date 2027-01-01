import type { Field } from "payload"

import { amount } from "@/fields/amount"

/** The name that the shop plugin makes of the store's currency, and by which it reads a price. */
export const PRICE = "priceInINR"

/** The one price of a product, or of one of its options, in paise (CAT-5): what a shopper pays, GST included. */
export const price = amount({
  name: PRICE,
  label: "Price, ₹",
  description: "Shown on the product's page and its card: what a shopper pays, GST included.",
})

/** Whether a field holds the plugin's own price, with its tick for the currency and its form in dollars. */
const isPluginsPrice = (field: Field): boolean =>
  ("name" in field && field.name === PRICE) ||
  ("fields" in field && field.fields.some(isPluginsPrice))

/** The plugin's fields of a product or an option, with the store's price in the place of its own. */
export function withOnePrice(fields: Field[], own: Field = price): Field[] {
  if (fields.filter(isPluginsPrice).length !== 1)
    throw new Error("The shop plugin gives its prices another way now")
  return fields.map((field) => (isPluginsPrice(field) ? own : field))
}
