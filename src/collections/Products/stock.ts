import type { Field, TextField } from "payload"

import { numberFrom } from "@/fields/number-from"
import { pastDay } from "@/fields/past-day"
import { shown } from "@/fields/shown"
import type { Product } from "@/payload-types"

type Data = Partial<Product> | undefined
/** Whether the product is sold as options, each with a price, a count and a SKU of its own. */
export const hasOptions = (data: Data) => data?.enableVariants === true

/** What names one thing that can be bought, such as KANTHA-SAR-001: a product, or each of its options. */
export const sku: TextField = {
  name: "sku",
  type: "text",
  label: "SKU",
  admin: {
    components: { Cell: "@/components/admin/sku-cell#SkuCell" },
    description: "Shown on the product's page, under Seller details, as the piece's code.",
  },
}

const assorted = shown(
  "Shown under the price: what the shopper receives, since it differs from the photographs.",
  300
)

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
      description: "Shown on the product's page, under Made after you order.",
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
  pastDay({
    name: "arrivedOn",
    label: "Arrived on",
    description:
      "Shown on the home and in the shop's order, the newest first. The products of one craft that came on the same day are one batch.",
  }),
]
