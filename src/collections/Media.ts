import type { CollectionConfig } from "payload"

import {
  FixedToolbarFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from "@payloadcms/richtext-lexical"
import path from "path"
import { fileURLToPath } from "url"

import { adminOnly } from "@/access/adminOnly"
import { queuedUploads } from "@/endpoints/queuedUploads"
import { shown } from "@/fields/shown"
import { cutAgain } from "@/hooks/cutAgain"
import { redrawPhotograph, redrawWithoutPhotograph } from "@/hooks/redrawFrame"
import { rewriteUpload } from "@/hooks/rewriteUpload"
import { TYPES } from "@/lib/photographs/limits"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export const Media: CollectionConfig = {
  admin: {
    group: "Content",
    components: { beforeListTable: ["@/components/admin/photograph-uses#UnusedPhotographs"] },
    defaultColumns: ["filename", "alt", "uses", "updatedAt"],
  },
  slug: "media",
  access: {
    create: adminOnly,
    delete: adminOnly,
    // A file is handed out only while its photograph is on the list. Otherwise one that the disk or the bucket failed to
    // delete would stay open at its address.
    read: ({ isReadingStaticFile }) =>
      isReadingStaticFile ? { filename: { exists: true } } : true,
    update: adminOnly,
  },
  fields: [
    {
      name: "alt",
      type: "text",
      label: "Alt text",
      ...shown(
        "Shown to a shopper who can’t see the photograph: what is in it, such as: A brass owl on a green cloth, from the front. Until it has these words, the photograph stays hidden on every product’s page.",
        300
      ),
    },
    {
      name: "caption",
      type: "richText",
      admin: { description: "Shown under the photograph where it stands across a page." },
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()]
        },
      }),
    },
    {
      name: "uses",
      type: "ui",
      label: "Where it shows",
      admin: {
        components: {
          Cell: "@/components/admin/photograph-uses#UsesCell",
          Field: "@/components/admin/photograph-uses#UsesField",
        },
        disableBulkEdit: true,
        position: "sidebar",
      },
    },
  ],
  endpoints: queuedUploads,
  hooks: {
    beforeOperation: [rewriteUpload, cutAgain],
    afterChange: [redrawPhotograph],
    afterDelete: [redrawWithoutPhotograph],
  },
  upload: {
    // The small copy of each, for emails and lists (CAT-38): an upright JPEG, which every email program shows, cut round
    // the photograph's marked point. One smaller than that has a copy too, so that none has to be asked for.
    imageSizes: [
      {
        name: "small",
        width: 320,
        height: 400,
        withoutEnlargement: false,
        formatOptions: { format: "jpeg", options: { quality: 80 } },
      },
    ],
    adminThumbnail: "small",
    // What the file picker offers, and an iPhone's makes a JPEG of its own photographs for it. What a file is, its bytes
    // alone say (rewriteUpload).
    mimeTypes: TYPES,
    // What Payload fetched by itself would come in after rewriteUpload has looked.
    pasteURL: false,
    // The tests name a folder of their own (DEV-30). Nobody else sets it.
    staticDir: process.env.MEDIA_DIR || path.resolve(dirname, "../../public/media"),
  },
}
