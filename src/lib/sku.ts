// What names one thing that can be bought: its craft's word, its item type's code and a number of three digits, as in
// KANTHA-SAR-001. From the old store.

const SHAPE = /^[A-Z]{3,10}-[A-Z]{3}-\d{3}$/
/** As long as one of that shape can be. */
export const LONGEST_SKU = "ABCDEFGHIJ-SAR-001".length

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

type Word = string | null | undefined

/**
 * What every SKU of a craft and an item type starts with, or null while one of the two isn't chosen, or has no word or
 * code yet: a craft that is a draft may lack its own, and so does a copy of either.
 */
export function skuStart(
  craft: Readonly<{ skuWord?: Word }> | null,
  itemType: Readonly<{ skuCode?: Word }> | null
): string | null {
  const [word, code] = [craft?.skuWord?.trim(), itemType?.skuCode?.trim()]
  return word && code ? `${word}-${code}` : null
}

const LAST = 999

/**
 * The next free SKU that starts so: one past the highest in use, so a number that was given up by hand in between stays
 * free. It is null past 999.
 */
export function nextSku(start: string, inUse: Iterable<string>): string | null {
  let highest = 0
  for (const sku of inUse)
    if (skuProblem(sku, start) === null) highest = Math.max(highest, Number(sku.slice(-3)))
  return highest < LAST ? `${start}-${String(highest + 1).padStart(3, "0")}` : null
}
