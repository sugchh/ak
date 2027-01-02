// @vitest-environment node
import configPromise from "@payload-config"
import type { Field } from "payload"
import { expect, it } from "vitest"

import { fieldsIn } from "../tests/stack/fields"

// The rules of the product form that its config keeps, and those of every form (step 2, CAT-16, CAT-17, CAT-21 and
// CAT-72). tests/e2e/product-form.e2e.spec.ts and tests/e2e/leave.e2e.spec.ts fill the forms in.

const { admin, collections, globals } = await configPromise
const products = collections.find(({ slug }) => slug === "products")!
const label = (field: Field) => ("label" in field ? field.label : undefined)
const all = (fields: Field[]) => fieldsIn(fields).map(({ field }) => field)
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
  expect(names(beside).filter(Boolean).slice(0, 6)).toEqual([
    ...["verdict", "craft", "itemType", "copyFrom", "sku", "generateSlug"],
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

// CAT-70 and CAT-71: an option's form has the product's own fields for what may differ in it.
it("an option's measurements, parcel and what's included are asked for as the product's are", () => {
  const option = collections.find(({ slug }) => slug === "variants")!
  const named = (fields: Field[]) =>
    fieldsIn(fields)
      .filter(({ path }) => /^(sizes|included|notIncluded|parcel)\b/.test(path))
      .filter(({ field }) => "name" in field && field.name !== "id")
      .map(({ path, field }) => [path, label(field)])
      .sort()
  expect(named(option.fields)).toEqual(named(products.fields))
  expect(named(option.fields)).toContainEqual(["parcel.grams", "Weight in grams"])
  // What grows stands under what doesn't (CAT-16).
  const order = option.fields.flatMap((field) => ("name" in field ? field.name : []))
  const own = ["sku", "parcel", "sizes", "included", "notIncluded"]
  expect(order.filter((name) => own.includes(name))).toEqual(own)
})

// CAT-72
it("a measurement is taken on the piece, and the form says which go all the way round", () => {
  const found = fieldsIn(products.fields)
  const measure = found.find(({ path }) => path === "sizes.measure")!
  const options = "options" in measure.field ? measure.field.options : []
  expect(options.map((each) => (typeof each === "string" ? each : each.label))).toEqual([
    ...["Length", "Width", "Height", "Diameter"],
    ...["Chest, all the way round", "Waist, all the way round", "Shoulder", "Sleeve"],
  ])
  expect(measure.says).toContain("on the piece itself, and not on the person who wears it")
})

// CAT-72. A choice of options can be called Size.
it("the measurements are called that in the form of a product and of an option, and no size", () => {
  for (const slug of ["products", "variants"]) {
    const { fields } = collections.find((each) => each.slug === slug)!
    const list = all(fields).find((field) => "name" in field && field.name === "sizes")!
    expect(label(list), slug).toBe("Measurements")
    expect("labels" in list && list.labels, slug).toEqual({
      singular: "Measurement",
      plural: "Measurements",
    })
    const says = fieldsIn(fields).flatMap(({ path, says }) =>
      /^sizes\b/.test(path) ? [says ?? ""] : []
    )
    expect(says.join(" "), slug).not.toMatch(/\bsizes?\b/i)
  }
})

// CAT-69
it("the form says what options are for, where a product is sold as options", () => {
  const { says } = fieldsIn(products.fields).find(({ path }) => path === "enableVariants")!
  expect(says).toContain("the same piece in another size, or with and without something")
  expect(says).toContain(
    "differ in one thing, such as Size or Blouse piece, and never in two at once"
  )
  expect(says).toContain("another colour or pattern is a product of its own")
  expect(says).toContain("its own card, photographs and name, since a search doesn't read options")
})

// GLOSSARY.md, Option: "variant" is the shop plugin's word, and stays in the code.
it("the store owner reads of options, and of no variant, in a product's form and in the list of them", () => {
  const ofOptions = all(products.fields).filter(
    (field) => "name" in field && /variant/i.test(field.name)
  )
  expect(ofOptions.map(label)).toEqual([
    "Which option it shows",
    "Sold as options",
    "What its options differ in",
    "Options",
  ])
  const { admin, labels } = collections.find(({ slug }) => slug === "variants")!
  expect(labels).toEqual({ singular: "Option", plural: "Options" })
  // The plugin's own words offer a colour, which is a product of its own (CAT-69).
  expect(admin.description).toBe(
    "The same piece in another size, or with and without something. What you leave empty takes the product's."
  )
})
