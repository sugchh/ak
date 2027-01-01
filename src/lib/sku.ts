// What names one thing that can be bought: its craft's word, its item type's code and a number of three digits, as in
// KANTHA-SAR-001. From the old store. The next free number comes with the product form (ticket #9).

const SHAPE = /^[A-Z]{3,10}-[A-Z]{3}-\d{3}$/

/**
 * What is wrong with a SKU, or null. `start` is what each SKU of its product starts with, such as KANTHA-SAR, or null
 * while its craft or its item type isn't chosen: what is missing then is named by itself.
 */
export function skuProblem(
  sku: string | null | undefined,
  start: string | null
): "missing" | "malformed" | "misplaced" | null {
  if (!sku?.trim()) return "missing"
  if (!SHAPE.test(sku)) return "malformed"
  return start === null || sku.startsWith(`${start}-`) ? null : "misplaced"
}
