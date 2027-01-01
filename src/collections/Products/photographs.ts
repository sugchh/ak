import type { Field, Where } from "payload"

import type { Product } from "@/payload-types"

import { rights } from "./rights"

/** What a photograph shows, and the words that name it on the product's page. The first is the main one. */
const SHOWS = [
  { label: "The piece in full", value: "full" },
  { label: "Up close", value: "detail" },
  { label: "For scale", value: "scale" },
  { label: "The reverse", value: "reverse" },
  { label: "The label", value: "label" },
  { label: "In its setting", value: "context" },
] as const

/** The product's photographs, in the order that shoppers see them. */
export const photographs: Field = {
  name: "photographs",
  type: "array",
  labels: { singular: "Photograph", plural: "Photographs" },
  admin: { description: "Shoppers see them in this order, the first one large." },
  fields: [
    { name: "image", type: "upload", relationTo: "media", required: true },
    {
      name: "shows",
      type: "select",
      defaultValue: "full",
      label: "What it shows",
      options: [...SHOWS],
    },
    {
      name: "variantOption",
      type: "relationship",
      relationTo: "variantOptions",
      admin: {
        condition: (data: Partial<Product> | undefined) =>
          data?.enableVariants === true && Boolean(data.variantTypes?.length),
      },
      filterOptions: ({ data }: { data: Partial<Product> | undefined }): Where => {
        const kinds = (data?.enableVariants && data.variantTypes) || []
        return {
          variantType: {
            in: kinds.map((kind) => (typeof kind === "object" ? kind.id : kind)),
          },
        }
      },
    },
    rights,
  ],
}
