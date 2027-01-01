import type { Field } from "payload"

import { numberFrom } from "@/fields/number-from"
import type { Product } from "@/payload-types"

type Data = Partial<Product> | undefined
/** Whether the product is sold as options, each with a price, a count and a SKU of its own. */
export const hasOptions = (data: Data) => data?.enableVariants === true

/** How the product comes to be in stock (CAT-3), and when it came. lib/stock-nature.ts says how each behaves. */
export const stock: Field[] = [
  {
    type: "row",
    fields: [
      {
        name: "stockNature",
        type: "select",
        label: "Stock nature",
        admin: { components: { afterInput: ["@/components/admin/stock-hints#StockHints"] } },
        options: [
          { label: "One of a kind", value: "one_of_a_kind" },
          { label: "Small batch", value: "small_batch" },
          { label: "Assorted design", value: "assorted" },
          { label: "Made to order", value: "made_to_order" },
        ],
      },
      {
        name: "arrivedOn",
        type: "date",
        label: "Arrived on",
        admin: {
          date: { pickerAppearance: "dayOnly", displayFormat: "d MMM yyyy" },
          description: "The products of one craft that came on the same day are one batch.",
        },
      },
    ],
  },
  {
    name: "assortedNote",
    type: "textarea",
    label: "Note on the design",
    admin: {
      condition: (data: Data) => data?.stockNature === "assorted",
      description: "What the shopper receives, since it differs from the photographs.",
    },
  },
  {
    name: "daysToMake",
    type: "group",
    label: "Days to make it",
    admin: { condition: (data: Data) => data?.stockNature === "made_to_order" },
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

const OPTIONS = ["enableVariants", "variantTypes", "variants"]
/** The shop plugin's fields that make the options of a product, apart from its others. */
export const withoutOptions = (fields: Field[]) => {
  const isOfOptions = (field: Field) => "name" in field && OPTIONS.includes(field.name)
  return { options: fields.filter(isOfOptions), others: fields.filter((one) => !isOfOptions(one)) }
}
