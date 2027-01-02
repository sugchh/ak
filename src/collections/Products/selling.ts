import type { Field, GroupField, NumberField } from "payload"

import { adminOnlyFieldAccess } from "@/access/adminOnlyFieldAccess"
import { numberFrom } from "@/fields/number-from"

/** No page shows them, and Payload's own API gives them to nobody but who runs the store. */
const access = { read: adminOnlyFieldAccess }

/**
 * A parcel's weight and size, of a product as it is packed or of an option of it (CAT-70). `under` is a part that
 * the form draws under each of its numbers.
 */
export const parcelOf = (description: string, under?: string): GroupField => {
  const number = (name: string, label: string, own?: string): NumberField => ({
    ...numberFrom(0, { name, label }),
    admin: { components: { afterInput: [own, under].filter((part) => part !== undefined) } },
  })
  return {
    name: "parcel",
    type: "group",
    access,
    admin: { description },
    fields: [
      {
        type: "row",
        fields: [
          number("grams", "Weight in grams", "@/components/admin/light-weight#LightWeight"),
          number("length", "Length in cm"),
          number("width", "Width in cm"),
          number("height", "Height in cm"),
        ],
      },
    ],
  }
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
  parcelOf("The product as it is packed."),
]
