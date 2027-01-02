import { seoPlugin } from "@payloadcms/plugin-seo"
import type { FieldHook, Plugin } from "payload"
import type { GenerateTitle, GenerateURL } from "@payloadcms/plugin-seo/types"
import { ecommercePlugin } from "@payloadcms/plugin-ecommerce"

import type { Order, Page, Product } from "@/payload-types"
import { addressIn, isMoving } from "@/lib/folders"
import { RUPEES } from "@/lib/money"
import { getServerSideURL } from "@/utilities/getURL"
import { CartsCollection } from "@/collections/Carts"
import {
  ProductsCollection,
  VariantOptionsCollection,
  VariantTypesCollection,
  VariantsCollection,
} from "@/collections/Products"
import { adminOrPublishedStatus } from "@/access/adminOrPublishedStatus"
import { adminOnlyFieldAccess } from "@/access/adminOnlyFieldAccess"
import { customerOnlyFieldAccess } from "@/access/customerOnlyFieldAccess"
import { isAdmin } from "@/access/isAdmin"
import { isDocumentOwner } from "@/access/isDocumentOwner"
import { inRupeesPlugin } from "./inRupees"
import { keepReasonsPlugin } from "./keepReasons"
import { manyAtOncePlugin } from "./manyAtOnce"
import { recordChangesPlugin } from "./recordChanges"
import { refuseOldTabPlugin } from "./refuseOldTab"
import { storagePlugin } from "./storage"
import { wholeToPublishPlugin } from "./wholeToPublish"
import { withoutNulPlugin } from "./withoutNul"

const generateTitle: GenerateTitle<Product | Page> = ({ doc }) => {
  return doc?.title ? `${doc.title} | ArtisanKatha` : "ArtisanKatha"
}

const generateURL: GenerateURL<Product | Page> = ({ collectionConfig, doc }) => {
  const url = getServerSideURL()
  if (!doc?.slug) return url
  const list = collectionConfig?.slug ?? ""
  return `${url}${isMoving(list) ? addressIn(list, doc.slug) : `/${doc.slug}`}`
}

export const plugins: Plugin[] = [
  ecommercePlugin({
    access: {
      adminOnlyFieldAccess,
      adminOrPublishedStatus,
      isAdmin,
      isCustomer: customerOnlyFieldAccess,
      isDocumentOwner,
    },
    carts: { cartsCollectionOverride: CartsCollection },
    currencies: { defaultCurrency: RUPEES.code, supportedCurrencies: [RUPEES] },
    customers: {
      slug: "users",
    },
    orders: {
      ordersCollectionOverride: ({ defaultCollection }) => ({
        ...defaultCollection,
        fields: [
          ...defaultCollection.fields,
          {
            name: "accessToken",
            type: "text",
            unique: true,
            index: true,
            admin: {
              position: "sidebar",
              readOnly: true,
            },
            hooks: {
              beforeValidate: [
                (({ value, operation }) =>
                  operation === "create" || !value
                    ? crypto.randomUUID()
                    : value) satisfies FieldHook<Order, unknown>,
              ],
            },
          },
        ],
      }),
    },
    products: {
      productsCollectionOverride: ProductsCollection,
      variants: {
        variantOptionsCollectionOverride: VariantOptionsCollection,
        variantTypesCollectionOverride: VariantTypesCollection,
        variantsCollectionOverride: VariantsCollection,
      },
    },
  }),
  inRupeesPlugin,
  recordChangesPlugin,
  // After the shop plugin, which brings the products: this one answers the SEO tab only of a list that is there.
  seoPlugin({
    generateTitle,
    generateURL,
  }),
  wholeToPublishPlugin,
  storagePlugin,
  keepReasonsPlugin,
  refuseOldTabPlugin,
  manyAtOncePlugin,
  withoutNulPlugin,
]
