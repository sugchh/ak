import type { ClientField } from "payload"
import { expect, it } from "vitest"

import { nameOfField } from "./name-of-field"

// CAT-67 and CAT-33: the form names a field as its labels do.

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
const name = (path: string) => nameOfField(FIELDS, path, (at) => BLOCKS[at])

it("names a field by its label, in its tab and its row", () => {
  expect(name("title")).toBe("Name")
  expect(name("district")).toBe("District")
  expect(name("hero.words")).toBe("Opening › Words")
  expect(name("meta.title")).toBe("SEO › Title")
  expect(name("layout.0.heading")).toBe("Content › Band of words 1 › Heading")
  expect(name("layout.1.columns.2.link")).toBe("Content › Columns 2 › Column 3 › Link")
})

it("names a list itself, and knows no field that isn't there", () => {
  expect(name("layout")).toBe("Content › Layout")
  expect(name("layout.0.nothing")).toBeNull()
  expect(name("nothing")).toBeNull()
})
