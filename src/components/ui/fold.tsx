import type { ReactNode } from "react"

import { PlusIcon } from "@/components/icons/drawn"

/**
 * A row that opens what stands under it (DESIGN.md, Accordion): a native disclosure, so it needs no script. Its words
 * are in the page whether it is open or not, and its plus turns into a minus.
 */
export function Fold({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <details className="fold border-rule not-first:border-t-1">
      <summary className="-mx-2 flex min-h-14 list-none items-center justify-between gap-4 rounded-thumb px-2 py-3 font-bold transition-colors over:text-neem pressed:bg-khadi lg:min-h-18 [&::-webkit-details-marker]:hidden">
        {title}
        <PlusIcon size={20} className="size-5 shrink-0" focusable="false" />
      </summary>
      <div className="max-w-measure pb-6">{children}</div>
    </details>
  )
}
