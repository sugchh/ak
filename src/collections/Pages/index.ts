import type { CollectionConfig, FieldHook } from "payload"

import type { Page } from "@/payload-types"

import { Band } from "@/blocks/Band/config"
import { Banner } from "@/blocks/Banner/config"
import { Statements } from "@/blocks/Statements/config"
import { generatePreviewPath } from "@/utilities/generatePreviewPath"
import { adminOnly } from "@/access/adminOnly"
import { CallToAction } from "@/blocks/CallToAction/config"
import { Content } from "@/blocks/Content/config"
import { MediaBlock } from "@/blocks/MediaBlock/config"
import { hero } from "@/fields/hero"
import { shown } from "@/fields/shown"
import { nameInAddress } from "@/fields/slug"
import { adminOrPublishedStatus } from "@/access/adminOrPublishedStatus"
import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from "@payloadcms/plugin-seo/fields"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { savesItself } from "../versions"
import { revalidatePage, revalidateDelete } from "./hooks/revalidatePage"

export const Pages: CollectionConfig = {
  slug: "pages",
  access: {
    create: adminOnly,
    delete: adminOnly,
    read: adminOrPublishedStatus,
    // Without a rule for them, Payload shows each version to whoever has signed in, a shopper included.
    readVersions: adminOnly,
    update: adminOnly,
  },
  admin: {
    group: "Content",
    defaultColumns: ["title", "slug", "updatedAt"],
    livePreview: {
      url: ({ data, req }) =>
        generatePreviewPath({
          slug: data?.["slug"],
          collection: "pages",
          req,
        }),
    },
    preview: (data, { req }) =>
      generatePreviewPath({
        slug: data?.["slug"],
        collection: "pages",
        req,
      }),
    useAsTitle: "title",
  },
  fields: [
    {
      name: "title",
      type: "text",
      custom: { isHeading: true },
      ...shown(
        "Shown in the browser's tab, in the way back over the page, and as its heading where its opening has none. A new page gets its address from it, such as /about-the-stall for About the stall. You can change that under Slug.",
        80
      ),
      required: true,
    },
    {
      name: "publishedOn",
      type: "date",
      admin: {
        date: {
          pickerAppearance: "dayAndTime",
        },
        position: "sidebar",
      },
      hooks: {
        beforeChange: [
          (({ siblingData, value }) =>
            siblingData._status === "published" && !value ? new Date() : value) satisfies FieldHook<
            Page,
            unknown,
            Partial<Page>
          >,
        ],
      },
    },
    {
      type: "tabs",
      tabs: [
        {
          fields: [hero],
          label: "Hero",
        },
        {
          fields: [
            {
              name: "layout",
              type: "blocks",
              admin: {
                description: "The parts of the page under its opening, in this order.",
              },
              // components/information/written-page.tsx draws each of them.
              blocks: [Band, Statements, CallToAction, Content, MediaBlock, Banner],
              required: true,
            },
          ],
          label: "Content",
        },
        {
          name: "meta",
          label: "SEO",
          fields: [
            OverviewField({
              titlePath: "meta.title",
              descriptionPath: "meta.description",
              imagePath: "meta.image",
            }),
            MetaTitleField({
              hasGenerateFn: true,
            }),
            MetaImageField({
              relationTo: "media",
            }),

            MetaDescriptionField({}),
            PreviewField({
              // if the `generateUrl` function is configured
              hasGenerateFn: true,

              // field paths to match the target field for data
              titlePath: "meta.title",
              descriptionPath: "meta.description",
            }),
          ],
        },
      ],
    },
    nameInAddress(),
  ],
  hooks: {
    afterChange: [revalidatePage, redrawLinks],
    afterDelete: [revalidateDelete, redrawLinksWithout],
  },
  versions: savesItself,
}
