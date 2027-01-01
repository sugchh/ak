import type { Field, TextField } from "payload"

import { numberFrom } from "@/fields/number-from"
import { pastDay } from "@/fields/past-day"
import type { Product } from "@/payload-types"

type Data = Partial<Product> | undefined
/** Whether the product is sold as options, each with a price, a count and a SKU of its own. */
export const hasOptions = (data: Data) => data?.enableVariants === true

/** What names one thing that can be bought, such as KANTHA-SAR-001: a product, or each of its options. */
export const sku: TextField = {
  name: "sku",
  type: "text",
  label: "SKU",
  admin: { components: { Cell: "@/components/admin/sku-cell#SkuCell" } },
}

/** How the product comes to be in stock (CAT-3), and when it came. lib/stock-nature.ts says how each behaves. */
export const stock: Field[] = [
  {
    name: "stockNature",
    type: "select",
    label: "Stock nature",
    options: [
      { label: "One of a kind", value: "one_of_a_kind" },
      { label: "Small batch", value: "small_batch" },
      { label: "Assorted design", value: "assorted" },
      { label: "Made to order", value: "made_to_order" },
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
  pastDay({
    name: "arrivedOn",
    label: "Arrived on",
    description: "The products of one craft that came on the same day are one batch.",
  }),
]
