"use client"

import { DefaultListView } from "@payloadcms/ui"
import type { ListViewClientProps } from "payload"

import { RupeesFilter } from "./rupees-filter"

/**
 * Payload's own list, whose filters by these amounts take rupees. Payload looks for a field's own filter among the
 * outermost fields of a list alone, and a product's price stands in a tab.
 */
export const RupeesList = ({
  amounts,
  renderedFilters,
  ...own
}: ListViewClientProps & Readonly<{ amounts: readonly string[] }>) => (
  <DefaultListView
    {...own}
    renderedFilters={
      new Map([
        ...(renderedFilters ?? []),
        ...amounts.map((path) => [path, <RupeesFilter key={path} />] as const),
      ])
    }
  />
)
