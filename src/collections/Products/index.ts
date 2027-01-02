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
import { keepAddress } from "@/hooks/keepAddress"
import { noMoveAmongMany } from "@/hooks/noMoveAmongMany"
import { redrawLinks, redrawLinksWithout } from "@/hooks/redrawFrame"
import type { Product } from "@/payload-types"
import { generatePreviewPath } from "@/utilities/generatePreviewPath"

import { savesOnPress } from "../versions"
import { address } from "./address"
import { saveCount, withCountInList } from "./count"
import { facts } from "./facts"
import { findByOption } from "./find-by-option"
import { lists } from "./lists"
import { mainPhotograph } from "./main-photograph"
import { ofOption } from "./of-option"
import { offer } from "./offer"
import { photographs } from "./photographs"
import { PRICE, price, withOnePrice } from "./price"
import { selling } from "./selling"
import { sku } from "./sku"
import { withoutOptions } from "./sold-as-options"
import { hasOptions, inHalf, stock } from "./stock"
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

const unmoved = noMoveAmongMany("products")
/** What a product has besides: each address that it was published at leads to it, and what its options hold finds it. */
const withProductsOwn = (
  hooks: NonNullable<CollectionConfig["hooks"]>
): NonNullable<CollectionConfig["hooks"]> => ({
  ...hooks,
  beforeOperation: [...(hooks.beforeOperation ?? []), findByOption, unmoved.beforeOperation],
  beforeChange: [...(hooks.beforeChange ?? []), unmoved.beforeChange],
  afterChange: [...(hooks.afterChange ?? []), keepAddress("products")],
})

/** The options of a product, each with a price, a count and a SKU of its own, and with what differs in it (CAT-70). */
export const VariantsCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  labels: { singular: "Option", plural: "Options" },
  admin: {
    ...defaultCollection.admin,
    description:
      "The same piece in another size, or with and without something. What you leave empty takes the product's.",
  },
  access: { ...defaultCollection.access, read: adminOrShownOption, readVersions: adminOnly },
  hooks: withRedrawnLinks(defaultCollection),
  endpoints: [...(defaultCollection.endpoints || []), ...optionEndpoints],
  fields: [verdictOfOption, ...withOnePrice(defaultCollection.fields), sku, ...ofOption],
  versions: savesOnPress,
})

/** The values that an option is chosen by, such as Small. An option without one is kept from shoppers (CAT-7). */
export const VariantOptionsCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  hooks: withRedrawnLinks(defaultCollection),
})

/** What an option is chosen by, such as Size. A product's page and the check of its claims read its name (CAT-54). */
export const VariantTypesCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  hooks: withRedrawnLinks(defaultCollection),
})

/** A field beside the form, under the verdict (CAT-16). */
const beside = <Own extends Field>(field: Own): Own => ({
  ...field,
  admin: { ...field.admin, position: "sidebar" },
})

/** A field that stands on the form while the product has no options, since each option has its own. */
const ofNoOption = <Own extends Field>(field: Own): Own => ({
  ...field,
  admin: { ...field.admin, condition: (data: Partial<Product> | undefined) => !hasOptions(data) },
})

/** What it costs, how many there are, and what the invoice and the courier need. Its options come last: each is a form. */
function sold(fields: Field[]): Field[] {
  const { options, others } = withoutOptions(
    withCountInList(withOnePrice(fields, ofNoOption(price)))
  )
  return [...stock, { type: "row", fields: others.map(inHalf) }, ...selling, ...options]
}

export const ProductsCollection: CollectionOverride = ({ defaultCollection }) => ({
  ...defaultCollection,
  // Without a rule for them, Payload shows each version to whoever has signed in, a shopper included.
  access: { ...defaultCollection.access, read: adminOrShownProduct, readVersions: adminOnly },
  endpoints: [...(defaultCollection.endpoints || []), ...productEndpoints, saveCount, offer],
  hooks: withProductsOwn(withRedrawnLinks(defaultCollection)),
  defaultSort: "-createdAt",
  admin: {
    ...defaultCollection.admin,
    components: {
      ...withHiddenProducts(defaultCollection.admin?.components),
      edit: {
        ...defaultCollection.admin?.components?.edit,
        PublishButton: "@/components/admin/publish-asking#PublishAsking",
      },
    },
    defaultColumns: [
      "title",
      "mainPhotograph",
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
  // What decides whether shoppers see it stands beside the form, with what names it. Each tab is short, and nothing
  // stands under the photographs, which grow (CAT-16).
  fields: [
    title,
    mainPhotograph,
    verdict,
    ...lists,
    beside(ofNoOption(sku)),
    address,
    {
      type: "tabs",
      tabs: [
        { label: "Words and photographs", fields: [...words, photographs] },
        { label: "Facts", fields: facts },
        { label: "Price, stock and parcel", fields: sold(defaultCollection.fields) },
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
  ],
  versions: savesOnPress,
})
