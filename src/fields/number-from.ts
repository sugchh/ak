import type { NumberField } from "payload"

type Counted = Readonly<{ name: string; label?: string; defaultValue?: number; required?: boolean }>

/** A number that somebody counts or measures: `least` or more, and never below it. */
export const numberFrom = (least: number, field: Counted): NumberField => ({
  ...field,
  type: "number",
  min: least,
})
