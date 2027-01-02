"use client"

import type { NumberFieldClient, DefaultCellComponentProps } from "payload"

import { formatINR } from "@/lib/money"

import { hasOptions, IN_ITS_OPTIONS } from "./in-its-options"

/** An amount as a shopper reads it, or a dash. A draft may hold one that the store would refuse. */
export const rupeesIn = (paise: unknown) =>
  typeof paise === "number" && Number.isSafeInteger(paise) ? formatINR(paise) : "–"

/** An amount in one of the admin panel's lists, as a shopper reads it. */
export function RupeesCell({ cellData, rowData }: DefaultCellComponentProps<NumberFieldClient>) {
  // A shopper pays the price of an option then, and never the product's own.
  if (hasOptions(rowData)) return IN_ITS_OPTIONS
  return rupeesIn(cellData)
}
