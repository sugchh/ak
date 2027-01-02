"use client"

import type { DefaultCellComponentProps, TextFieldClient } from "payload"

import { hasOptions, IN_ITS_OPTIONS } from "./in-its-options"

/** The SKU in the list of products. Each option has its own, and the product's means nothing then. */
export function SkuCell({ cellData, rowData }: DefaultCellComponentProps<TextFieldClient>) {
  if (hasOptions(rowData)) return IN_ITS_OPTIONS
  return typeof cellData === "string" && cellData.trim() ? cellData : "–"
}
