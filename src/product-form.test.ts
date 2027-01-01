// @vitest-environment node
import configPromise from "@payload-config"
import type { Field } from "payload"
import { expect, it } from "vitest"

import { PRODUCTS } from "@/seed/catalogue"

// The rules of the product form that its config keeps, and those of every form (step 2, CAT-16, CAT-17, CAT-21 and
// CAT-28). tests/e2e/product-form.e2e.spec.ts and tests/e2e/leave.e2e.spec.ts fill the forms in.

const { admin, collections, globals } = await configPromise
const products = collections.find(({ slug }) => slug === "products")!
const label = (field: Field) => ("label" in field ? field.label : undefined)
/** Every field inside these, those of a row, a group or a tab too. */
const all = (fields: Field[]): Field[] =>
  fields.flatMap((field) =>
    field.type === "tabs"
      ? field.tabs.flatMap((tab) => all(tab.fields))
      : "fields" in field
        ? [field, ...all(field.fields)]
        : [field]
  )
const names = (fields: Field[]) => all(fields).map((field) => ("name" in field ? field.name : ""))

// CAT-21. A list or a setting that a later ticket adds has it by itself.
it("every form of the admin panel says whether it holds something unsaved, and one guard asks", () => {
  expect(admin.components?.providers).toContain("@/components/admin/leave-guard#LeaveGuard")
  // Payload's own, such as what it remembers of the panel, have no form.
  for (const { slug, admin } of collections.filter(({ slug }) => !slug.startsWith("payload-")))
    expect(admin.components?.edit?.beforeDocumentControls, slug).toContain(
      "@/components/admin/leave-guard#UnsavedForm"
    )
  for (const { slug, admin } of globals)
    expect(admin?.components?.elements?.beforeDocumentControls, slug).toContain(
      "@/components/admin/leave-guard#UnsavedForm"
    )
})

// CAT-16
it("the verdict is the first thing beside the form, and what the SKU and the address are made of follows it", () => {
  const beside = products.fields.filter(({ admin }) => admin?.position === "sidebar")
  expect(names(beside).filter(Boolean).slice(0, 7)).toEqual([
    ...["verdict", "craft", "itemType", "copyFrom", "category", "sku"],
    "generateSlug",
  ])
})

it("nothing stands under a product's photographs, which push it down as they grow", () => {
  const tabs = products.fields.flatMap((field) => (field.type === "tabs" ? field.tabs : []))
  const holder = tabs.find(({ fields }) => names(fields).includes("photographs"))!
  const last = holder.fields.at(-1)!
  expect("name" in last && last.name).toBe("photographs")
})

// CAT-17
it("a parcel is weighed in grams, and every size is in centimetres", () => {
  const parcel = all(products.fields).find((field) => "name" in field && field.name === "parcel")!
  const sizes = all(products.fields).find((field) => "name" in field && field.name === "sizes")!
  const numbers = (field: Field) =>
    "fields" in field
      ? all(field.fields)
          .filter(({ type }) => type === "number")
          .map(label)
      : []
  expect(numbers(parcel)).toEqual([
    "Weight in grams",
    "Length in cm",
    "Width in cm",
    "Height in cm",
  ])
  expect(numbers(sizes)).toEqual(["In cm"])
})

// CAT-28. Ticket #20 adds the rest of the 73.
it("no small batch of the sample data is a single piece", () => {
  for (const { title, stockNature, inventory } of PRODUCTS)
    expect(stockNature === "small_batch" && inventory === 1, title).toBe(false)
})
