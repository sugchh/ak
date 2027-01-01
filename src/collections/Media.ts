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
import { cutAgain } from "@/hooks/cutAgain"
import { redrawPhotograph, redrawWithoutPhotograph } from "@/hooks/redrawFrame"
import { rewriteUpload } from "@/hooks/rewriteUpload"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export const Media: CollectionConfig = {
  admin: {
    group: "Content",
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
      admin: {
        description:
          "What the photograph shows, for a shopper who can’t see it, such as: A brass owl on a green cloth, from the front. Until it has these words, the photograph stays hidden from shoppers.",
      },
    },
    {
      name: "caption",
      type: "richText",
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()]
        },
      }),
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
    // What Payload fetched by itself would come in after rewriteUpload has looked.
    pasteURL: false,
    // The tests name a folder of their own (DEV-30). Nobody else sets it.
    staticDir: process.env.MEDIA_DIR || path.resolve(dirname, "../../public/media"),
  },
}
