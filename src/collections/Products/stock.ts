import type { Field } from "payload"

import { numberFrom } from "@/fields/number-from"
import { pastDay } from "@/fields/past-day"
import { shown } from "@/fields/shown"
import type { Product } from "@/payload-types"

type Data = Partial<Product> | undefined
/** Whether the product is sold as options, each with a price, a count and a SKU of its own. */
export const hasOptions = (data: Data) => data?.enableVariants === true

const assorted = shown(
  "Shown under the price: what the shopper receives, since it differs from the photographs.",
  300
)

/** A field that takes half of its row, whatever the words under it ask for, so that a tab stays short (CAT-16). */
export const inHalf = <Own extends Field>(field: Own): Own => ({
  ...field,
  admin: { ...field.admin, width: "50%" },
})

/** How the product comes to be in stock (CAT-3), and when it came. `stockLine` in lib/product.ts says how each behaves. */
export const stock: Field[] = [
  {
    type: "row",
    fields: [
      inHalf({
        name: "stockNature",
        type: "select",
        label: "Stock nature",
        admin: {
          components: { afterInput: ["@/components/admin/stock-hints#StockHints"] },
          description:
            "Shown on the product's page, beside the price: it decides what stands there of how many are left.",
        },
        options: [
          { label: "One of a kind", value: "one_of_a_kind" },
          { label: "Small batch", value: "small_batch" },
          { label: "Assorted design", value: "assorted" },
          { label: "Made to order", value: "made_to_order" },
        ],
      }),
      inHalf(
        pastDay({
          name: "arrivedOn",
          label: "Arrived on",
          description:
            "Shown on the home and in the shop's order, the newest first. The products of one craft that came on the same day are one batch.",
        })
      ),
    ],
  },
  {
    name: "assortedNote",
    type: "textarea",
    label: "Note on the design",
    admin: {
      ...assorted.admin,
      condition: (data: Data) => data?.stockNature === "assorted",
    },
    maxLength: assorted.maxLength,
  },
  {
    name: "daysToMake",
    type: "group",
    label: "Days to make it",
    admin: {
      condition: (data: Data) => data?.stockNature === "made_to_order",
      description:
        "No page has them yet. The product's page says that it is made after you order, without a number.",
    },
    fields: [
      {
        type: "row",
        fields: [
          numberFrom(0, { name: "from", label: "At least" }),
          numberFrom(0, { name: "to", label: "At most" }),
        ],
      },
    ],
  },
]

/** What the store owner calls the shop plugin's fields that make the options of a product. */
const OPTIONS = new Map([
  ["enableVariants", "Sold as options"],
  ["variantTypes", "What its options differ in"],
  ["variants", "Options"],
])
/** Those fields, apart from its others. */
export function withoutOptions(fields: Field[]) {
  const labelOf = (field: Field) => ("name" in field ? OPTIONS.get(field.name) : undefined)
  return {
    options: fields.flatMap((field) => {
      const label = labelOf(field)
      return label === undefined ? [] : [{ ...field, label }]
    }),
    others: fields.filter((field) => labelOf(field) === undefined),
  }
}
