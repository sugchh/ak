import type { ArrayField, Field, Where } from "payload"

import { withImages } from "@/lib/photographs/gone"
import type { Product } from "@/payload-types"
import { isObject } from "@/utilities/is-object"
import { numberOf } from "@/utilities/number-of"

import { rights } from "./rights"

/** What a photograph shows. Its name on the product's page follows from it (`PHOTO_NAMES` in lib/product-words.ts). */
const SHOWS = [
  { label: "The piece in full", value: "full" },
  { label: "Up close", value: "detail" },
  { label: "For scale", value: "scale" },
  { label: "The reverse", value: "reverse" },
  { label: "The label", value: "label" },
  { label: "In its setting", value: "context" },
] as const

const onlyOneMain: ArrayField["validate"] = (given) => {
  // A form gives the number of its rows, 0, in the place of an empty list.
  const rows: unknown[] = Array.isArray(given) ? given : []
  const isMain = (row: unknown) => isObject(row) && row["main"] === true
  return (
    rows.filter(isMain).length <= 1 ||
    "Two photographs are marked as the main one. Take the mark off one of them."
  )
}

const withoutGone = ({ value }: { value?: unknown }): unknown =>
  Array.isArray(value) ? withImages(value) : value

/** The product's photographs, in the order that shoppers see them (CAT-25). */
export const photographs: Field = {
  name: "photographs",
  type: "array",
  labels: { singular: "Photograph", plural: "Photographs" },
  admin: {
    description:
      "Shown in this order on the product’s page, so moving one here moves it there too. The first is also the one on the card, unless another is marked as the main photograph.",
  },
  // Postgres empties the place of a photograph that is deleted (CAT-58). Its row would keep the product from being saved
  // until somebody takes it away, so no form and no save has it, nor a version that is brought back.
  hooks: { afterRead: [withoutGone], beforeValidate: [withoutGone] },
  validate: onlyOneMain,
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
      name: "main",
      type: "checkbox",
      label: "Main photograph",
      admin: { description: "The one on the card, wherever it stands in the row." },
    },
    {
      name: "variantOption",
      type: "relationship",
      label: "Which option it shows",
      relationTo: "variantOptions",
      admin: {
        condition: (data: Partial<Product> | undefined) =>
          data?.enableVariants === true && Boolean(data.variantTypes?.length),
      },
      filterOptions: ({ data }: { data: Partial<Product> | undefined }): Where => {
        const kinds = (data?.enableVariants && data.variantTypes) || []
        return {
          variantType: {
            in: kinds.map(numberOf),
          },
        }
      },
    },
    rights,
  ],
}
