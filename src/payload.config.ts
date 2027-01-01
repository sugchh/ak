import { postgresAdapter } from "@payloadcms/db-postgres"

import {
  BoldFeature,
  EXPERIMENTAL_TableFeature,
  IndentFeature,
  ItalicFeature,
  LinkFeature,
  OrderedListFeature,
  UnderlineFeature,
  UnorderedListFeature,
  lexicalEditor,
} from "@payloadcms/richtext-lexical"
import path from "path"
import { buildConfig } from "payload"
import { fileURLToPath } from "url"

import { Categories } from "@/collections/Categories"
import { Changes } from "@/collections/Changes"
import { Crafts } from "@/collections/Crafts"
import { ItemTypes } from "@/collections/ItemTypes"
import { MakingMethods } from "@/collections/MakingMethods"
import { Materials } from "@/collections/Materials"
import { Media } from "@/collections/Media"
import { OldAddresses } from "@/collections/OldAddresses"
import { Pages } from "@/collections/Pages"
import { Users } from "@/collections/Users"
import { validateAddress } from "@/fields/link"
import { LIMITS, WORDS } from "@/lib/photographs/limits"
import { sharpForPayload } from "@/lib/photographs/payload-sharp"
import { Business } from "@/globals/Business"
import { Footer } from "@/globals/Footer"
import { Header } from "@/globals/Header"
import { plugins } from "./plugins"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    components: {
      providers: [
        "@/components/admin/panel-guard#PanelGuard",
        "@/components/admin/upload-limits#UploadLimits",
        "@/components/admin/leave-guard#LeaveGuard",
        "@/components/admin/restore-asking#RestoreAsking",
      ],
    },
    // The widths at which the real page stands beside its form (CAT-61): a phone's, as it is drawn, and a laptop's.
    livePreview: {
      breakpoints: [
        { label: "Phone", name: "phone", width: 390, height: 844 },
        { label: "Laptop", name: "laptop", width: 1280, height: 800 },
      ],
    },
    user: Users.slug,
  },
  collections: [
    Users,
    Pages,
    Media,
    Crafts,
    ItemTypes,
    Categories,
    Materials,
    MakingMethods,
    OldAddresses,
    Changes,
  ],
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || "",
      // How long a question waits for one of the ten connections. Without a limit, questions that keep one
      // and wait for another wait for ever, and every page of the store with them.
      connectionTimeoutMillis: 5_000,
    },
  }),
  editor: lexicalEditor({
    features: () => {
      return [
        UnderlineFeature(),
        BoldFeature(),
        ItalicFeature(),
        OrderedListFeature(),
        UnorderedListFeature(),
        LinkFeature({
          enabledCollections: ["pages"],
          fields: ({ defaultFields }) => {
            const defaultFieldsWithoutUrl = defaultFields.filter((field) => {
              if ("name" in field && field.name === "url") return false
              return true
            })

            return [
              ...defaultFieldsWithoutUrl,
              {
                name: "url",
                type: "text",
                admin: {
                  // What stands beside it, since the first is the whole page's.
                  condition: (_, { linkType } = {}) => linkType !== "internal",
                },
                label: ({ t }) => t("fields:enterURL"),
                required: true,
                validate: validateAddress,
              },
            ]
          },
        }),
        IndentFeature(),
        EXPERIMENTAL_TableFeature(),
      ]
    },
  }),
  endpoints: [],
  globals: [Header, Footer, Business],
  plugins,
  sharp: sharpForPayload,
  secret: process.env.PAYLOAD_SECRET || "",
  typescript: {
    // The tests write none of the repo's files: Payload would write this one after their run.
    autoGenerate: process.env.NODE_ENV !== "test",
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  // No more than this is read of a file, whoever sends it and wherever to. The reader stops as it reaches its limit,
  // so a file that is just as large as it may be needs one byte more.
  upload: { limits: { fileSize: LIMITS.bytes + 1 }, responseOnLimit: WORDS.tooLarge },
})
