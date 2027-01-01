import { ClockIcon } from "@/components/icons/drawn"
import type { StockCount, StockLine } from "@/lib/product"

type Tagged = Exclude<StockLine, { state: "counted" }>

/** A tag's look for each thing that it says. One without an edge of its own has a clear one, for forced colours. */
const LOOKS: Readonly<Record<Tagged["state"], string>> = {
  sold: "border-kajal bg-cotton text-kajal",
  one: "border-rani bg-cotton text-rani",
  assorted: "border-transparent bg-neem-soft text-neem",
  made: "border-rani bg-rani text-cotton",
}

const Tag = ({ state, tag }: Tagged) => (
  <span
    className={`inline-flex min-h-6 max-w-full items-center rounded-sm border px-2 text-label uppercase ${LOOKS[state]}`}
  >
    {tag}
  </span>
)

/** How many are left, in a small panel. The words say it, and the dot only shows it. */
const Count = ({ mark, words }: StockCount) => (
  <span className="flex items-start gap-2 rounded-sm bg-cloth px-2.5 py-1 text-small">
    <span
      aria-hidden="true"
      className={`mt-1.5 size-2 shrink-0 rounded-pill ${mark === "few" ? "bg-rani" : "bg-neem"}`}
    />
    <span className="font-bold">{words}</span>
  </span>
)

/** What stands beside the price: a tag for what the product's stock nature says, or how many are left. */
export const StockBesidePrice = ({ line }: Readonly<{ line: StockLine }>) =>
  line.state === "counted" ? <Count {...line.count} /> : <Tag {...line} />

/** What goes with the tag, on a line under the price: what it means, or how many are left. */
export function StockUnderPrice({ line }: Readonly<{ line: StockLine }>) {
  switch (line.state) {
    case "one":
      return <p className="mt-3 text-balance lg:mt-2">{line.means}</p>
    case "made":
      return (
        <p className="mt-3 flex items-start gap-2 lg:mt-2">
          <ClockIcon size={20} className="mt-0.5 size-5 shrink-0" focusable="false" />
          <span>{line.means}</span>
        </p>
      )
    case "assorted":
      return (
        <p className="mt-3 flex lg:mt-2">
          <Count {...line.count} />
        </p>
      )
    case "sold":
    case "counted":
      return null
  }
}
