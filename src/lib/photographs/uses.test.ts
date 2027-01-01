// @vitest-environment node
import { BlocksFeature, lexicalEditor, UploadFeature } from "@payloadcms/richtext-lexical"
import { postgresAdapter } from "@payloadcms/db-postgres"
import { buildConfig, type PayloadRequest } from "payload"
import { expect, it } from "vitest"

import { line, linkWith, richText, say } from "../../../tests/stack/rich-text"

import { photographsIn, takesPhotographs } from "./uses"

// CAT-58: where a document holds photographs, read from its fields. tests/int/photograph-uses.int.spec.ts has each place of
// the store's own. No rich text of it takes a photograph yet, so here is one that does.

/** As much of a request as a rich text's upload looks at: that there is a list of photographs. */
const req = { payload: { collections: { media: {} }, config: {} } } as unknown as PayloadRequest

const image = { name: "image", type: "upload", relationTo: "media" } as const
const stories = async () => {
  const { collections } = await buildConfig({
    secret: "not-for-production",
    db: postgresAdapter({ pool: {} }),
    typescript: { autoGenerate: false },
    collections: [
      { slug: "media", upload: true, fields: [] },
      {
        slug: "stories",
        fields: [
          {
            type: "tabs",
            tabs: [
              { label: "First", fields: [{ type: "row", fields: [image] }] },
              {
                name: "second",
                fields: [{ name: "many", type: "upload", relationTo: "media", hasMany: true }],
              },
            ],
          },
          // This config has lists of its own, and the types know the store's alone.
          { name: "either", type: "relationship", relationTo: ["stories", "media"] as never },
          {
            name: "words",
            type: "richText",
            editor: lexicalEditor({
              features: ({ defaultFeatures }) => [
                ...defaultFeatures,
                UploadFeature({
                  collections: { media: { fields: [{ ...image, name: "behind" }] } },
                }),
                BlocksFeature({
                  blocks: [
                    { slug: "pair", fields: [{ name: "pairs", type: "array", fields: [image] }] },
                  ],
                  inlineBlocks: [{ slug: "mark", fields: [image] }],
                }),
              ],
            }),
          },
        ],
      },
    ],
  })
  return collections.find(({ slug }) => (slug as string) === "stories")!.flattenedFields
}

it("finds a photograph in a row, a tab, a list, a field that takes other things too, and in rich text with what stands in it", async () => {
  const block = (type: string, fields: object) => ({ type, version: 1, fields })
  const words = richText(
    line(
      say("A saree, "),
      linkWith("whole", { linkType: "internal", doc: { relationTo: "media", value: 5 } }),
      block("inlineBlock", { blockType: "mark", image: 6 })
    ),
    { type: "upload", version: 3, relationTo: "media", value: 7, fields: { behind: 8 } },
    block("block", { blockType: "pair", pairs: [{ image: 9 }, { image: { id: 10 } }] })
  )
  const story = {
    image: 1,
    second: { many: [2, { id: 3 }] },
    either: { relationTo: "media", value: 4 },
    words,
  }
  expect([...photographsIn(await stories(), story, req)].sort((a, b) => a - b)).toEqual([
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  ])
})

it("counts nothing else that has a number, and stands where nothing is filled in", async () => {
  const fields = await stories()
  expect(takesPhotographs(fields)).toBe(true)
  expect(takesPhotographs(fields.filter(({ type }) => type === "text"))).toBe(false)
  const words = richText({ type: "upload", relationTo: "stories", value: 12, fields: {} } as never)
  expect([
    ...photographsIn(fields, { id: 1, either: { relationTo: "stories", value: 11 }, words }, req),
  ]).toEqual([])
  for (const empty of [null, {}, { image: null, second: null, either: null, words: null }])
    expect([...photographsIn(fields, empty, req)]).toEqual([])
})
