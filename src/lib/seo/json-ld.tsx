// The structured data a page gives to search engines. The serialiser escapes "<", so a product's name
// can never close the script element. From the old store's file of the same name, whose builder for
// the store comes with the home (step 3).

import type { Crumb } from "@/components/layout/navigation"
import { addressIn } from "@/lib/folders"
import { priceForMachines } from "@/lib/money"
import { photographAddress } from "@/lib/photograph-address"
import { offerOf, shownPhotographs, stockLine, type StockLine } from "@/lib/product"
import type { Product } from "@/payload-types"

export type JsonLdValue =
  string | number | boolean | null | JsonLdValue[] | { [key: string]: JsonLdValue | undefined }

export function serializeJsonLd(value: JsonLdValue): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c")
}

export function JsonLd({ data }: { data: JsonLdValue }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line store/no-raw-html -- JSON-LD has no other way in, and the serialiser escapes it
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  )
}

/** A trail as a BreadcrumbList, each step numbered from one and absolute on the site's origin. */
export function breadcrumbJsonLd(trail: readonly Crumb[], origin: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: new URL(crumb.path, origin).href,
    })),
  } satisfies JsonLdValue
}

const NEW_CONDITION = "https://schema.org/NewCondition"

/** What the page's stock line says, as an Offer says it: made to order is a pre-order. No count goes with it (CAT-55). */
const AVAILABILITY: Readonly<Record<StockLine["state"], string>> = {
  one: "https://schema.org/InStock",
  assorted: "https://schema.org/InStock",
  counted: "https://schema.org/InStock",
  made: "https://schema.org/PreOrder",
  sold: "https://schema.org/OutOfStock",
}

/**
 * A product as a Product, with an Offer for what its page shows: the product itself, or the first of its options that
 * is left. Ticket #16 gives each option an offer of its own, at its own address. While its price is missing or 0,
 * search engines are told no price and no stock (PRD-10). Shoppers never see such a product, so this is a second guard.
 */
export function productJsonLd(product: Product, origin: string) {
  const { price, left, sku } = offerOf(product)
  const named = sku === null ? {} : { sku }
  const { state } = stockLine(product.stockNature, left)
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    ...(product.description?.trim() && { description: product.description }),
    image: shownPhotographs(product).map(
      ({ image }) => new URL(photographAddress(image), origin).href
    ),
    ...named,
    brand: { "@type": "Brand", name: "ArtisanKatha" },
    countryOfOrigin: "IN",
    itemCondition: NEW_CONDITION,
    ...(price !== null && {
      offers: {
        "@type": "Offer",
        ...named,
        url: new URL(addressIn("products", product.slug), origin).href,
        price: priceForMachines(price),
        priceCurrency: "INR",
        availability: AVAILABILITY[state],
        itemCondition: NEW_CONDITION,
      },
    }),
  } satisfies JsonLdValue
}
