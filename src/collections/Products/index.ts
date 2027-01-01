import type { CollectionOverride } from "@payloadcms/plugin-ecommerce/types"
import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from "@payloadcms/plugin-seo/fields"
import type { CollectionConfig, Field } from "payload"

import { adminOnly } from "@/access/adminOnly"
import { adminOrShownOption, adminOrShownProduct } from "@/access/shownProducts"
import { nameInAddress } from "@/fields/slug"
import { keepAddress } from "@/hooks/keepAddress"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import { addressIn } from "@/lib/data/old-addresses"
import type { Product } from "@/payload-types"
import { generatePreviewPath } from "@/utilities/generatePreviewPath"

import { savesOnPress } from "../versions"
import { saveCount, withCountInList } from "./count"
import { facts } from "./facts"
import { findByOptionsSku } from "./find-by-sku"
import { lists } from "./lists"
import { photographs } from "./photographs"
import { PRICE, price, withOnePrice } from "./price"
import { selling } from "./selling"
import { hasOptions, sku, stock } from "./stock"
import { thumbnail } from "./thumbnail"
import {
  optionEndpoints,
  productEndpoints,
  verdict,
  verdictOfOption,
  withHiddenProducts,
} from "./verdict"
import { title, words } from "./words"

// A product and its options: the shop plugin's stock and options, and the store's own fields around them (CAT-1). Each
// group of the store's fields is a file beside this one.

/** What the header, the menu and the footer link to follows what is for sale, and what shoppers can see. */
const withRedrawnLinks = ({ hooks }: CollectionConfig): NonNullable<CollectionConfig["hooks"]> => ({
  ...hooks,
  afterChange: [...(hooks?.afterChange ?? []), redrawLinks],
  afterDelete: [...(hooks?.afterDelete ?? []), redrawLinksWithout],
})

/** What a product has besides: each address that it was published at leads to it, and an option's SKU finds it. */
const withProductsOwn = (
  hooks: NonNullable<CollectionConfig["hooks"]>
): NonNullable<CollectionConfig["hooks"]> => ({
  ...hooks,
  beforeOperation: [...(hooks.beforeOperation ?? []), findByOptionsSku],
  afterChange: [...(hooks.afterChange ?? []), keepAddress("products")],
})

/** The options of a product, each with a price, a count and a SKU of its own. */
export const VariantsCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  access: { ...defaultCollection.access, read: adminOrShownOption, readVersions: adminOnly },
  hooks: withRedrawnLinks(defaultCollection),
  endpoints: [...(defaultCollection.endpoints || []), ...optionEndpoints],
  fields: [verdictOfOption, ...withOnePrice(defaultCollection.fields), sku],
  versions: savesOnPress,
})

/** The values that an option is chosen by, such as Red. An option without one is kept from shoppers (CAT-7). */
export const VariantOptionsCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  hooks: withRedrawnLinks(defaultCollection),
})

/** A field that stands on the form while the product has no options, since each option has its own. */
const ofNoOption = <Own extends Field>(field: Own): Own => ({
  ...field,
  admin: { ...field.admin, condition: (data: Partial<Product> | undefined) => !hasOptions(data) },
})

export const ProductsCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  // Without a rule for them, Payload shows each version to whoever has signed in, a shopper included.
  access: { ...defaultCollection.access, read: adminOrShownProduct, readVersions: adminOnly },
  endpoints: [...(defaultCollection.endpoints || []), ...productEndpoints, saveCount],
  hooks: withProductsOwn(withRedrawnLinks(defaultCollection)),
  defaultSort: "-createdAt",
  admin: {
    ...defaultCollection.admin,
    components: {
      ...withHiddenProducts(defaultCollection.admin?.components),
      edit: {
        ...defaultCollection.admin?.components?.edit,
        PublishButton: {
          path: "@/components/admin/publish-asking#PublishAsking",
          clientProps: { folder: addressIn("products", "").slice(0, -1) },
        },
      },
    },
    defaultColumns: [
      "title",
      "thumbnail",
      "sku",
      "itemType",
      PRICE,
      "inventory",
      "verdict",
      "_status",
    ],
    listSearchableFields: ["title", "sku"],
    livePreview: {
      url: ({ data, req }) =>
        generatePreviewPath({
          slug: data?.["slug"],
          collection: "products",
          req,
        }),
    },
    preview: (data, { req }) =>
      generatePreviewPath({
        slug: data?.["slug"],
        collection: "products",
        req,
      }),
    useAsTitle: "title",
  },
  defaultPopulate: {
    ...defaultCollection.defaultPopulate,
    title: true,
    slug: true,
    variantOptions: true,
    variants: true,
    enableVariants: true,
    photographs: true,
    [PRICE]: true,
    inventory: true,
    meta: true,
  },
  fields: [
    title,
    thumbnail,
    verdict,
    {
      type: "tabs",
      tabs: [
        { label: "Content", fields: [...words, photographs, ...facts] },
        {
          label: "Product Details",
          fields: [
            ...stock,
            ...withCountInList(withOnePrice(defaultCollection.fields, ofNoOption(price))),
            ofNoOption(sku),
            ...selling,
          ],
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
    ...lists,
    nameInAddress(),
  ],
  versions: savesOnPress,
})
