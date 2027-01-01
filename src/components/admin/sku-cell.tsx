"use client"

import type { DefaultCellComponentProps, TextFieldClient } from "payload"

/** The SKU in the list of products. Each option has its own, and the product's means nothing then. */
export function SkuCell({ cellData, rowData }: DefaultCellComponentProps<TextFieldClient>) {
  if (rowData?.["enableVariants"] === true) return "In its options"
  return typeof cellData === "string" && cellData.trim() ? cellData : "–"
}
