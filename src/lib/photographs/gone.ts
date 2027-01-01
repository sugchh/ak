import { isObject } from "@/utilities/deepMerge"

/** The rows of a list of photographs but for those whose photograph is gone. One that was read without it stays. */
export const withImages = <Row>(rows: readonly Row[]): Row[] =>
  rows.filter((row) => !isObject(row) || row["image"] !== null)
