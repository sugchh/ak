"use client"

import type { NumberFieldClient, DefaultCellComponentProps } from "payload"

import { formatINR } from "@/lib/money"

/** An amount in one of the admin panel's lists, as a shopper reads it. */
export const RupeesCell = ({ cellData }: DefaultCellComponentProps<NumberFieldClient>) =>
  // A draft may hold an amount that the store would refuse, and a product with options has no price itself.
  Number.isSafeInteger(cellData) ? formatINR(cellData) : "–"
