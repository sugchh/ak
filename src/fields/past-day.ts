import type { DateField, DateFieldValidation } from "payload"
import { date } from "payload/shared"

import { dayOf, todayInIndia } from "@/lib/india-day"

const LATER = "This day hasn’t come yet. Choose today or a day before it."

/** Refuses a day after today, by India's clock (CAT-32). */
const validate: DateFieldValidation = async (picked, options) => {
  const isDate = await date(picked, options)
  if (isDate !== true || !picked) return isDate
  return dayOf(picked) <= todayInIndia() || LATER
}

/** A day on which something has happened: today or one before it. */
export const pastDay = ({
  name,
  label,
  description,
}: Readonly<Record<"name" | "label" | "description", string>>): DateField => ({
  name,
  type: "date",
  label,
  admin: {
    date: { pickerAppearance: "dayOnly", displayFormat: "d MMM yyyy" },
    description,
  },
  validate,
})
