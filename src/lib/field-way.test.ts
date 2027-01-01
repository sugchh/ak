import type { ClientField } from "payload"
import { expect, it } from "vitest"

import { wayTo } from "./field-way"

// CAT-67 and CAT-33: the form names a field as its labels do, and knows what to open to get there.

const text = (name: string, label: string) => ({ type: "text", name, label })
const FIELDS = [
  text("title", "Name"),
  { type: "row", fields: [text("district", "District")] },
  {
    type: "tabs",
    tabs: [
      {
        label: "Opening",
        fields: [{ type: "group", name: "hero", label: false, fields: [text("words", "Words")] }],
      },
      {
        label: "Content",
        fields: [
          {
            type: "blocks",
            name: "layout",
            label: "Layout",
            blocks: [
              {
                slug: "band",
                labels: { singular: "Band of words" },
                fields: [text("heading", "Heading")],
              },
              {
                slug: "columns",
                labels: { singular: "Columns" },
                fields: [
                  {
                    type: "array",
                    name: "columns",
                    label: "Columns",
                    labels: { singular: "Column" },
                    fields: [
                      { type: "collapsible", label: "More", fields: [text("link", "Link")] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { name: "meta", label: "SEO", fields: [text("title", "Title")] },
    ],
  },
] as unknown as ClientField[]
const BLOCKS: Record<string, unknown> = {
  "layout.1.blockType": "columns",
  "layout.0.blockType": "band",
}
const way = (path: string) => wayTo(FIELDS, path, (at) => BLOCKS[at])

it("names a field by its label, in its tab and its row", () => {
  expect(way("title")).toEqual({ name: "Name", tabs: [], rows: [] })
  expect(way("district")).toEqual({ name: "District", tabs: [], rows: [] })
  expect(way("hero.words")).toEqual({ name: "Opening › Words", tabs: ["Opening"], rows: [] })
  expect(way("meta.title")).toEqual({ name: "SEO › Title", tabs: ["SEO"], rows: [] })
  expect(way("layout.0.heading")).toEqual({
    name: "Content › Band of words 1 › Heading",
    tabs: ["Content"],
    rows: [{ path: "layout", at: 0 }],
  })
  expect(way("layout.1.columns.2.link")).toEqual({
    name: "Content › Columns 2 › Column 3 › Link",
    tabs: ["Content"],
    rows: [
      { path: "layout", at: 1 },
      { path: "layout.1.columns", at: 2 },
    ],
  })
})

it("names a list itself, and knows no field that isn't there", () => {
  expect(way("layout")).toEqual({ name: "Content › Layout", tabs: ["Content"], rows: [] })
  expect(way("layout.0.nothing")).toBeNull()
  expect(way("nothing")).toBeNull()
})
