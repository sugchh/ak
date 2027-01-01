"use client"

import type { NumberFieldClient, DefaultCellComponentProps } from "payload"

import { formatINR } from "@/lib/money"

/** An amount in one of the admin panel's lists, as a shopper reads it. */
export function RupeesCell({ cellData, rowData }: DefaultCellComponentProps<NumberFieldClient>) {
  // A shopper pays the price of an option then, and never the product's own.
  if (rowData?.["enableVariants"] === true) return "In its options"
  // A draft may hold an amount that the store would refuse.
  return Number.isSafeInteger(cellData) ? formatINR(cellData) : "–"
}
