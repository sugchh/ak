/** What stands in the list of products in the place of what each option has of its own: a price, a count, a SKU. */
export const IN_ITS_OPTIONS = "In its options"

/** Whether a row of the list is a product with options. What it holds itself means nothing then (CAT-5). */
export const hasOptions = (row: Readonly<Record<string, unknown>> | undefined) =>
  row?.["enableVariants"] === true
