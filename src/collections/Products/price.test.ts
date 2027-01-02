// @vitest-environment node
import configPromise from "@payload-config"
import { flattenAllFields, type Field } from "payload"
import { describe, expect, it } from "vitest"

import { withOnePrice } from "./price"

// What the store's data holds of prices, read from the config that Payload makes its tables and forms from.

const collections = async () => (await configPromise).collections
/** Every field of a list, those inside a group, a tab or a row too. */
const fieldsOf = (fields: Field[]) => flattenAllFields({ fields })
const numbersOf = async (slug: string) => {
  const { fields } = (await collections()).find((each) => each.slug === slug)!
  return fieldsOf(fields).filter(({ type }) => type === "number")
}

// CAT-5: no second price list, no price for a region, and nothing that switches a price on or off.
it("a product and an option each have one price, and no other field about a price", async () => {
  for (const slug of ["products", "variants"]) {
    const { fields } = (await collections()).find((each) => each.slug === slug)!
    const names = fieldsOf(fields).map(({ name }) => name)
    expect(
      names.filter((name) => /price|cost|mrp|amount/i.test(name)),
      slug
    ).toEqual(["priceInINR"])
  }
})

// CAT-6: a discount would have to show on the product's page, the card and the bag, so none can be made.
it("nothing in the store makes a discount, a code for one or a promotion", async () => {
  const { globals } = await configPromise
  const names = [...(await collections()), ...globals].flatMap(({ slug, fields }) => [
    slug,
    ...fieldsOf(fields).map(({ name }) => `${slug}.${name}`),
  ])
  expect(names).toContain("products.priceInINR")
  expect(names.filter((name) => /discount|coupon|voucher|promo|offer|sale/i.test(name))).toEqual([])
})

describe("an amount in the admin panel", () => {
  const parts = async (slug: string, name: string) => {
    const field = (await numbersOf(slug)).find((each) => each.name === name)
    return field?.admin?.components
  }

  // CAT-4: the shop plugin writes ₹125,000.00 and 1499.00.
  it.each([
    ["products", "priceInINR"],
    ["variants", "priceInINR"],
    ["carts", "subtotal"],
    ["orders", "amount"],
    ["transactions", "amount"],
  ])("is shown by the store's own parts, in %s", async (slug, name) => {
    expect(await parts(slug, name)).toMatchObject({
      Cell: "@/components/admin/rupees-cell#RupeesCell",
      Field: "@/components/admin/rupees-field#RupeesField",
    })
  })

  it("is nowhere left to the plugin's parts", async () => {
    const left = JSON.stringify(await collections(), (_, value: unknown) =>
      typeof value === "string" && /plugin-ecommerce.*#Price/.test(value) ? "THE PLUGIN'S" : value
    )
    expect(left).not.toContain("THE PLUGIN'S")
  })
})

it("says so when an update of the shop plugin brings its price another way", () => {
  const plugins: Field = {
    type: "group",
    fields: [{ type: "row", fields: [{ name: "priceInINR", type: "number" }] }],
  }
  const count: Field = { name: "inventory", type: "number" }
  expect(withOnePrice([count, plugins]).map((field) => "name" in field && field.name)).toEqual([
    "inventory",
    "priceInINR",
  ])
  expect(() => withOnePrice([count])).toThrow("another way")
})
