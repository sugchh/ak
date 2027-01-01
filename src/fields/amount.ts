import type { NumberField, NumberFieldSingleValidation } from "payload"

import { amountProblem } from "@/lib/money"

/** Holds an amount to ₹0 to ₹10,00,000, with two decimals at most (CAT-51). One that isn't there is no error. */
const validateAmount: NumberFieldSingleValidation = (paise) =>
  paise == null || (amountProblem(paise) ?? true)

/**
 * How the admin panel shows and takes an amount, in a form, in a list and its filters, and where two versions are
 * compared: in rupees, with Indian grouping (CAT-4).
 */
export const IN_RUPEES = {
  Cell: "@/components/admin/rupees-cell#RupeesCell",
  Diff: "@/components/admin/rupees-diff#RupeesDiff",
  Field: "@/components/admin/rupees-field#RupeesField",
} as const

type Amount = Readonly<{ name: string; label: string; description: string }>

/** An amount that the store owner types in rupees, and that the store keeps in paise. */
export const amount = ({ name, label, description }: Amount): NumberField => ({
  name,
  type: "number",
  label,
  admin: { components: IN_RUPEES, description },
  validate: validateAmount,
})
