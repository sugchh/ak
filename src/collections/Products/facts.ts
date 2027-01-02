import type { ArrayField, Field, TextField } from "payload"

import { numberFrom } from "@/fields/number-from"
import { shown } from "@/fields/shown"
import { STATES } from "@/lib/india"

/** Its measurements (CAT-72), which the code calls sizes. The form says how each is taken, so that the numbers of two pieces can be compared. */
export const sizes: ArrayField = {
  name: "sizes",
  type: "array",
  label: "Measurements",
  labels: { singular: "Measurement", plural: "Measurements" },
  admin: {
    description:
      "Shown among the product's facts: its own measurements, without its parcel. Take each on the piece itself, and not on the person who wears it.",
  },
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
            { label: "Chest, all the way round", value: "chest" },
            { label: "Waist, all the way round", value: "waist" },
            { label: "Shoulder", value: "shoulder" },
            { label: "Sleeve", value: "sleeve" },
          ],
          required: true,
        },
        numberFrom(0, { name: "centimetres", label: "In cm" }),
        {
          name: "of",
          type: "text",
          label: "Of which part",
          ...shown(
            "Shown with the measurement, only where the product has several parts, such as: each basket.",
            40
          ),
        },
      ],
    },
  ],
}

/** What a shopper receives, and then what they don't. The two go together (CAT-70). */
export const included: ArrayField = {
  name: "included",
  type: "array",
  label: "What's included",
  labels: { singular: "Item", plural: "Items" },
  admin: {
    description:
      "Shown on the product's page: what a shopper receives, as it reads after its number: 2, earrings.",
  },
  fields: [
    {
      type: "row",
      fields: [
        numberFrom(1, { name: "quantity", defaultValue: 1, required: true }),
        { name: "item", type: "text", ...shown("Shown after the number.", 120), required: true },
        { name: "note", type: "text", ...shown("Shown after the item.", 200) },
      ],
    },
  ],
}
export const notIncluded: TextField = {
  name: "notIncluded",
  type: "text",
  label: "Not included",
  ...shown(
    "Shown after what's included: what the photographs show and the parcel doesn't hold.",
    120
  ),
  hasMany: true,
}

/** What the store states of the product: where it is from, what it is made of, its sizes, and what comes with it. */
export const facts: Field[] = [
  {
    type: "row",
    fields: [
      {
        name: "district",
        type: "text",
        ...shown(
          "Shown on the product's page, after its craft's name: where it is from, such as Birbhum.",
          80
        ),
      },
      {
        name: "state",
        type: "select",
        admin: {
          description: "Shown on the product's page, after its district: Birbhum, West Bengal.",
        },
        options: [...STATES],
      },
    ],
  },
  {
    name: "materials",
    type: "relationship",
    admin: { description: "Shown first among the product's facts.", sortOptions: "title" },
    hasMany: true,
    relationTo: "materials",
  },
  {
    name: "makingMethod",
    type: "relationship",
    label: "Making method",
    admin: { description: "Shown among the product's facts.", sortOptions: "title" },
    relationTo: "makingMethods",
  },
  sizes,
  {
    name: "otherFacts",
    type: "array",
    label: "Other facts",
    labels: { singular: "Fact", plural: "Facts" },
    admin: {
      description:
        "Shown among the product's facts, such as Pattern, Closure or Blouse piece, each with what it is.",
    },
    fields: [
      {
        type: "row",
        fields: [
          { name: "name", type: "text", ...shown("Shown at the left.", 40), required: true },
          { name: "value", type: "text", ...shown("Shown beside it.", 120), required: true },
        ],
      },
    ],
  },
  included,
  notIncluded,
  {
    name: "care",
    type: "textarea",
    ...shown("Shown last among the product's facts: how to keep it.", 1000),
  },
]
