import { expect, it } from "vitest"

import { wayTo } from "./way-to-field"

// How a field is found in a form that Payload draws from a list of fields, some of which only hold others.
const fields = [
  { type: "text", name: "title", label: "Title" },
  {
    type: "tabs",
    tabs: [
      {
        label: "Content",
        fields: [
          { type: "row", fields: [{ type: "text", name: "district", label: "District" }] },
          {
            type: "array",
            name: "sizes",
            label: "Sizes",
            fields: [
              {
                type: "row",
                fields: [{ type: "number", name: "centimetres", label: "In cm" }],
              },
            ],
          },
        ],
      },
      {
        label: "Details",
        fields: [
          {
            type: "collapsible",
            label: "Courier",
            fields: [
              {
                type: "group",
                name: "parcel",
                label: "Parcel",
                fields: [{ type: "number", name: "grams", label: "Weight in grams" }],
              },
            ],
          },
        ],
      },
      { label: "Layout", fields: [{ type: "blocks", name: "layout", label: "Parts" }] },
      { name: "meta", label: "SEO", fields: [{ type: "text", name: "title", label: "Title" }] },
    ],
  },
]
const labels = (path: string) => wayTo(fields, path)?.flatMap(({ label }) => label ?? [])

it("names what holds a field, from the outside in, and the field itself last", () => {
  expect(labels("title")).toEqual(["Title"])
  expect(labels("district")).toEqual(["Content", "District"])
  expect(labels("sizes")).toEqual(["Content", "Sizes"])
  expect(labels("sizes.1.centimetres")).toEqual(["Content", "Sizes", "In cm"])
  expect(labels("parcel.grams")).toEqual(["Details", "Courier", "Parcel", "Weight in grams"])
  expect(labels("meta.title")).toEqual(["SEO", "Title"])
  expect(labels("layout.1.heading")).toEqual(["Layout", "Parts"])
})

it("finds no field that the form doesn't have", () => {
  for (const path of ["titles", "parcel.pounds", "meta", "district.name", ""])
    expect(wayTo(fields, path), path).toBeNull()
})
