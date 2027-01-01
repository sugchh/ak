import type { Field } from "payload"

import { numberFrom } from "@/fields/number-from"

/** What the invoice and the courier need of the product, and no shopper reads. */
export const selling: Field[] = [
  {
    type: "row",
    fields: [
      {
        name: "gstClass",
        type: "select",
        label: "GST class",
        admin: {
          description:
            "3% is for imitation jewellery. Clothing and made-up textiles pay 5%, or 18% above the price that the law sets.",
          width: "50%",
        },
        options: [
          { label: "3%", value: "flat_3" },
          { label: "5%", value: "flat_5" },
          { label: "Clothing and made-up textiles", value: "apparel_threshold" },
          { label: "18%", value: "flat_18" },
        ],
      },
      { name: "hsCode", type: "text", label: "HS code", admin: { width: "50%" } },
    ],
  },
  {
    name: "parcel",
    type: "group",
    admin: { description: "The product as it is packed." },
    fields: [
      {
        type: "row",
        fields: [
          {
            ...numberFrom(0, { name: "grams", label: "Weight in grams" }),
            admin: {
              components: { afterInput: ["@/components/admin/light-weight#LightWeight"] },
            },
          },
          numberFrom(0, { name: "length", label: "Length in cm" }),
          numberFrom(0, { name: "width", label: "Width in cm" }),
          numberFrom(0, { name: "height", label: "Height in cm" }),
        ],
      },
    ],
  },
]
