import type { Field, GroupField } from "payload"

import { adminOnlyFieldAccess } from "@/access/adminOnlyFieldAccess"
import { numberFrom } from "@/fields/number-from"

/** No page shows them, and Payload's own API gives them to nobody but who runs the store. */
const access = { read: adminOnlyFieldAccess }

/** What a shopper's parcel weighs, and how large it is: the product as it is packed, or an option of it (CAT-70). */
export const parcel: GroupField = {
  name: "parcel",
  type: "group",
  access,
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
}

/** What the invoice and the courier need of the product, and no shopper reads. */
export const selling: Field[] = [
  {
    type: "row",
    fields: [
      {
        name: "gstClass",
        type: "select",
        access,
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
      { name: "hsCode", type: "text", access, label: "HS code", admin: { width: "50%" } },
    ],
  },
  parcel,
]
