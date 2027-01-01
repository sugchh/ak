import { ClockIcon } from "@/components/icons/drawn"
import type { StockLine, StockMark } from "@/lib/product"

const DOT = "mt-1.5 size-2 shrink-0 rounded-pill"
const MARKS: Readonly<Record<Exclude<StockMark, "made">, string>> = {
  plenty: `${DOT} bg-neem`,
  few: `${DOT} bg-rani`,
  none: `${DOT} border border-kajal`,
}

/** How many of a product are left, in a small panel beside its price. The words say it, and the mark only shows it. */
export function StockPill({ line }: Readonly<{ line: StockLine }>) {
  if (line.mark === "made") return null
  return (
    <span
      className={`ml-2 flex items-start gap-2 rounded-sm px-2.5 py-1 text-small ${line.mark === "none" ? "bg-khadi" : "bg-cloth"}`}
    >
      <span aria-hidden="true" className={MARKS[line.mark]} />
      <span>
        <span className="font-bold">{line.words}</span> {line.rest}
      </span>
    </span>
  )
}

/** The line under the price of a product that is made to order. */
export function MadeToOrder({ line }: Readonly<{ line: StockLine }>) {
  if (line.mark !== "made") return null
  return (
    <p className="mt-3 flex items-start gap-2 lg:mt-2">
      <ClockIcon size={20} className="mt-0.5 size-5 shrink-0" focusable="false" />
      <span>{line.words}</span>
    </p>
  )
}
