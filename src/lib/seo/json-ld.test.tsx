import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { option, photo, whole, withOptions } from "@/lib/verdict.fixtures"

import { breadcrumbJsonLd, JsonLd, productJsonLd, serializeJsonLd } from "./json-ld"

// From the old store's test of the same name. The store's own comes with the home (step 3), and an offer for each
// option of a product with the choice between them (ticket #16).
const ORIGIN = "https://artisankatha.test"
describe("JsonLd", () => {
  it("escapes '<' so a title can never close the script", () => {
    expect(serializeJsonLd({ name: "</script><b>" })).toBe('{"name":"\\u003c/script>\\u003cb>"}')
    const markup = renderToStaticMarkup(<JsonLd data={{ name: "</script>" }} />)
    expect(markup).toBe('<script type="application/ld+json">{"name":"\\u003c/script>"}</script>')
  })
})

describe("breadcrumbJsonLd", () => {
  it("numbers the trail from one, each item absolute", () => {
    const trail = [
      { name: "Home", path: "/" },
      { name: "About", path: "/about" },
    ]
    expect(breadcrumbJsonLd(trail, "https://artisankatha.test").itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://artisankatha.test/" },
      { "@type": "ListItem", position: 2, name: "About", item: "https://artisankatha.test/about" },
    ])
  })
})

describe("productJsonLd", () => {
  it("writes a Product with its one Offer, the brand, the origin and the condition", () => {
    const url = "/api/media/file/photo-1.webp"
    const photographs = [{ image: { ...photo(1, "The saree"), url } }]
    expect(productJsonLd({ ...whole, photographs }, ORIGIN)).toEqual({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Indigo Kantha saree",
      description: "An indigo saree with running stitch.",
      image: [`${ORIGIN}${url}?v=2026-12-21T00:00:00.000Z`],
      sku: "KANTHA-SAR-001",
      brand: { "@type": "Brand", name: "ArtisanKatha" },
      countryOfOrigin: "IN",
      itemCondition: "https://schema.org/NewCondition",
      offers: {
        "@type": "Offer",
        sku: "KANTHA-SAR-001",
        url: `${ORIGIN}/products/indigo-kantha-saree`,
        price: "3200",
        priceCurrency: "INR",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    })
  })

  const offerOf = (more: object) => productJsonLd({ ...whole, ...more }, ORIGIN).offers

  // PRD-10
  it("tells search engines no price and no stock while the price is missing, 0 or wrong", () => {
    for (const priceInINR of [null, 0, -100, 99.5]) {
      const told = productJsonLd({ ...whole, priceInINR }, ORIGIN)
      expect(told, String(priceInINR)).not.toHaveProperty("offers")
      expect(JSON.stringify(told)).not.toMatch(/price|schema.org\/(In|OutOf)Stock/)
    }
    const small = withOptions(option(1, "Small", { priceInINR: 0 }))
    expect(productJsonLd(small, ORIGIN)).not.toHaveProperty("offers")
  })

  it("writes a price with paise, and never with commas", () => {
    expect(offerOf({ priceInINR: 149950 })).toMatchObject({ price: "1499.50" })
    expect(offerOf({ priceInINR: 12500000 })).toMatchObject({ price: "125000" })
  })

  // CAT-55
  it("says whether it is in stock, sold or made to order, and never how many are left", () => {
    const schema = (word: string) => ({ availability: `https://schema.org/${word}` })
    expect(offerOf({ inventory: 1 })).toMatchObject(schema("InStock"))
    expect(offerOf({ inventory: 0 })).toMatchObject(schema("OutOfStock"))
    expect(offerOf({ stockNature: "made_to_order" })).toMatchObject(schema("PreOrder"))
    expect(offerOf({ stockNature: "made_to_order", inventory: 0 })).toMatchObject(
      schema("OutOfStock")
    )
    expect(JSON.stringify(offerOf({ inventory: 4217 }))).not.toContain("4217")
  })

  it("gives the price of the option that the page shows", () => {
    const sold = option(1, "Small", { inventory: 0, priceInINR: 380000 })
    const told = productJsonLd(withOptions(sold, option(2, "Large")), ORIGIN)
    expect(told).toMatchObject({ sku: "KANTHA-SAR-002", offers: { price: "3300" } })
  })

  it("leaves out a description and photographs that the page doesn't have", () => {
    const bare = { ...whole, description: null, photographs: [{ image: photo(1, " ") }] }
    const told = productJsonLd(bare, ORIGIN)
    expect(told).not.toHaveProperty("description")
    expect(told).toMatchObject({ image: [] })
  })
})
