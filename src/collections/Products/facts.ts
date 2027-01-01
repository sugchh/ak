import type { Field } from "payload"

import { numberFrom } from "@/fields/number-from"
import { STATES } from "@/lib/india"

/** What the store states of the product: where it is from, what it is made of, its sizes, and what comes with it. */
export const facts: Field[] = [
  {
    type: "row",
    fields: [
      {
        name: "district",
        type: "text",
        admin: { description: "Where this product is from, such as Birbhum." },
      },
      { name: "state", type: "select", options: [...STATES] },
    ],
  },
  {
    name: "materials",
    type: "relationship",
    admin: { sortOptions: "title" },
    hasMany: true,
    relationTo: "materials",
  },
  {
    name: "makingMethod",
    type: "relationship",
    label: "Making method",
    admin: { sortOptions: "title" },
    relationTo: "makingMethods",
  },
  {
    name: "sizes",
    type: "array",
    labels: { singular: "Size", plural: "Sizes" },
    admin: { description: "The product's own, without its parcel." },
    fields: [
      {
        type: "row",
        fields: [
          {
            name: "measure",
            type: "select",
            options: [
              { label: "Length", value: "length" },
              { label: "Width", value: "width" },
              { label: "Height", value: "height" },
              { label: "Diameter", value: "diameter" },
            ],
            required: true,
          },
          numberFrom(0, { name: "centimetres", label: "In cm" }),
          {
            name: "of",
            type: "text",
            label: "Of which part",
            admin: { description: "Only where the product has several, such as: each basket." },
          },
        ],
      },
    ],
  },
  {
    name: "otherFacts",
    type: "array",
    label: "Other facts",
    labels: { singular: "Fact", plural: "Facts" },
    admin: { description: "Such as Pattern, Closure or Blouse piece, each with what it is." },
    fields: [
      {
        type: "row",
        fields: [
          { name: "name", type: "text", required: true },
          { name: "value", type: "text", required: true },
        ],
      },
    ],
  },
  {
    name: "included",
    type: "array",
    label: "What's included",
    labels: { singular: "Item", plural: "Items" },
    admin: { description: "What a shopper receives, as it reads after its number: 2, earrings." },
    fields: [
      {
        type: "row",
        fields: [
          numberFrom(1, { name: "quantity", defaultValue: 1, required: true }),
          { name: "item", type: "text", required: true },
          { name: "note", type: "text" },
        ],
      },
    ],
  },
  {
    name: "notIncluded",
    type: "text",
    label: "Not included",
    admin: { description: "What the photographs show and the parcel doesn't hold." },
    hasMany: true,
  },
  { name: "care", type: "textarea", admin: { description: "How to keep it." } },
]
