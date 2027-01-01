import type { TextField, TextFieldSingleValidation } from "payload"
import { text } from "payload/shared"

import { inDraftsToo } from "@/fields/only-one"
import { shown } from "@/fields/shown"
import { skuTaken, type Saved } from "@/lib/data/skus"
import { LONGEST_SKU, skuProblem } from "@/lib/sku"
import { isObject } from "@/utilities/deepMerge"
import { numberOf } from "@/utilities/number-of"

/** What the form says of a SKU of another shape. One that isn't there is no error: the verdict says so (CAT-7). */
const SHAPE = "Type it as CRAFT-TYPE-NNN, in capitals, such as KANTHA-SAR-001."

/** What it is the SKU of: a product, or an option of one. */
const savedAs = (list: string | undefined, id: unknown, data: object | undefined): Saved =>
  list === "variants"
    ? {
        kind: "option",
        id: numberOf(id),
        product: numberOf(isObject(data) ? data["product"] : undefined),
      }
    : { kind: "product", id: numberOf(id) }

/** A SKU has its shape (CAT-19), and nothing else in the store has it (CAT-52). */
const validate: TextFieldSingleValidation = async (value, options) => {
  const filled = text(value, options)
  if (filled !== true || !value) return filled
  if (skuProblem(value, null) === "malformed") return SHAPE
  const { collectionSlug, data, id, req } = options
  return (await skuTaken(req, value, savedAs(collectionSlug, id, data))) ?? true
}

const length = shown(
  "Shown on the product's page, under Seller details. Its craft and its item type make it.",
  LONGEST_SKU
)

/** What names one thing that can be bought, such as KANTHA-SAR-001: a product, or each of its options. */
export const sku: TextField = inDraftsToo(
  {
    name: "sku",
    type: "text",
    label: "SKU",
    ...length,
    admin: {
      ...length.admin,
      components: {
        Cell: "@/components/admin/sku-cell#SkuCell",
        afterInput: ["@/components/admin/offers#SkuOffer"],
      },
      disableBulkEdit: true,
    },
    hooks: {
      // A copy is another product, and gets a number of its own.
      beforeDuplicate: [() => null],
      beforeValidate: [
        ({ value }: { value?: unknown }): unknown =>
          typeof value === "string" ? value.trim() : value,
      ],
    },
    index: true,
    validate,
  },
  async (_, { collection, data, originalDoc, req, value }) => {
    const saved: Record<string, unknown> = { ...originalDoc, ...data }
    // A product with options has no use for its own, and its form doesn't show it.
    if (saved["enableVariants"] === true) return null
    return skuTaken(req, value, savedAs(collection?.slug, originalDoc?.id, saved))
  }
)
