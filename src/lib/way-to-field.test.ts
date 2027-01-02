import { expect, it } from "vitest"

import { inLine, namesOnWay, wayTo } from "./way-to-field"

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
            labels: { singular: "Size", plural: "Sizes" },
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
      {
        label: "Layout",
        fields: [
          {
            type: "blocks",
            name: "layout",
            label: "Parts",
            blocks: [
              {
                slug: "band",
                labels: { singular: "Band of words" },
                fields: [{ type: "text", name: "heading", label: "Heading" }],
              },
              {
                slug: "columns",
                labels: { singular: "Columns" },
                fields: [
                  {
                    type: "array",
                    name: "columns",
                    label: "Columns",
                    fields: [
                      {
                        type: "collapsible",
                        label: "More",
                        fields: [{ type: "text", name: "link" }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { name: "meta", label: "SEO", fields: [{ type: "text", name: "title", label: "Title" }] },
    ],
  },
]
const labels = (path: string) => wayTo(fields, path)?.flatMap(({ held: { label } }) => label ?? [])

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

// CAT-12, CAT-33 and CAT-67: the verdict and the list of refused fields call a field the same.
it("names each step as the form does: a list's row by its number, and a part of a page by its kind", () => {
  const parts: Record<string, unknown> = {
    "layout.0.blockType": "band",
    "layout.1.blockType": "columns",
  }
  const wordsOf = (label: unknown) => (typeof label === "string" ? label : "")
  const name = (path: string) => {
    const way = wayTo(fields, path, (at) => parts[at])
    return way && inLine(namesOnWay(way, wordsOf))
  }
  expect(name("title")).toBe("Title")
  expect(name("parcel.grams")).toBe("Details › Courier › Parcel › Weight in grams")
  expect(name("sizes.1.centimetres")).toBe("Content › Size 2 › In cm")
  expect(name("sizes")).toBe("Content › Sizes")
  expect(name("layout")).toBe("Layout › Parts")
  expect(name("layout.0.heading")).toBe("Layout › Band of words 1 › Heading")
  // A list without a word for one of its rows, and a field without a label.
  expect(name("layout.1.columns.2.link")).toBe("Layout › Columns 2 › Columns 3 › More › link")
  for (const none of ["layout.0.nothing", "nothing"]) expect(name(none)).toBeNull()
})
