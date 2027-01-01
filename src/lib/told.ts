import type { Place, Reason, Verdict } from "@/lib/verdict"

// What the admin panel says of a product: whether shoppers see it now, and what it still needs (CAT-10). The rules are
// lib/verdict.ts, and here are their words, for the message after a save, the form's panel and the lists alike.

/** A reason with the names that the admin panel gives its field (CAT-12). */
export type Named = Readonly<{
  /** What the field is of, such as "Option Red", when that isn't the product itself. */
  of: string | null
  label: string
  /** The tab or the group that holds the field, or the form that does. */
  where: string
  at: Place
  says: string
}>
type Naming = (reason: Reason) => Named

/** What is known of a product: the verdict on what was published, and on a draft of it that is newer. */
export type Known = Readonly<{ live: Verdict | null; newest: Verdict | null }>

/** What the form's panel shows. */
export type Told = Readonly<{
  isShown: boolean
  heading: string
  more: string | null
  needs: readonly Named[]
  notes: readonly Named[]
}>

/** A reason in one line: Option Red, “Price, ₹”: missing. */
const inOneLine = ({ of, label, says }: Named) => `${of ? `${of}, ` : ""}“${label}”: ${says}`

/** A message names so many reasons, and the form lists them all. */
const MOST = 3

function allInOneLine(reasons: readonly Reason[], name: Naming): string {
  const lines = reasons.slice(0, MOST).map((reason) => inOneLine(name(reason)))
  const others = reasons.length - lines.length
  return [...lines, ...(others > 0 ? [`and ${others} more`] : [])].join("; ")
}

/** What the admin panel says after a save. */
export function afterSave({ live, newest }: Known, name: Naming): string {
  const isSeen = live?.state === "shown"
  if (live && newest)
    return isSeen
      ? "Saved as a draft. Shoppers see the product as it was published, until you publish this"
      : "Saved as a draft. Shoppers can’t see this product until you publish it"
  if (live && isSeen)
    return live.isSold
      ? "Saved. Shoppers can see this product, and it has sold out"
      : "Saved. This product is on sale"
  const why = live
    ? allInOneLine(live.needs, name)
    : newest?.state === "trash"
      ? "it’s in the trash"
      : "it’s a draft"
  return `Saved, but shoppers can’t see this product: ${why}`
}

/** What a list of products says of one: of the verdict on what was published, if it is. */
export function inList(live: Verdict | undefined): string {
  if (!live) return "Not published"
  const { length } = live.needs
  if (live.state !== "shown")
    return `Hidden, for ${length === 1 ? "one reason" : `${length} reasons`}`
  return live.isSold ? "Sold out" : "On sale"
}

const seenNow = ({ isSold }: Verdict) =>
  isSold ? "Shoppers can see this product. It has sold out" : "This product is on sale"

/** What stands before the list of what is needed, or in its place. */
function beforeNeeds({ live, newest }: Known): string | null {
  const isSeen = live?.state === "shown"
  if (!newest) return isSeen ? null : "It is published, and it still needs:"
  if (newest.state === "trash") return "It’s in the trash."
  const isWhole = newest.needs.length === 0
  if (live) {
    const form = "This form holds a newer draft"
    if (isSeen)
      return isWhole
        ? `${form}. Shoppers see it once you publish it.`
        : `${form}. Published as it is, it would take the product off sale, since it needs:`
    return isWhole
      ? `${form}, and it has all that it needs. Publish it, and it is on sale.`
      : `${form}. Before it can go on sale, it needs:`
  }
  return isWhole
    ? "It’s a draft, and it has all that it needs. Publish it, and it is on sale."
    : "It’s a draft. Before it can go on sale, it needs:"
}

/**
 * What the form's panel says: what shoppers see now, by what was published, and what is still needed, by what the form
 * holds. Those are two things while a published product has a newer draft.
 */
export function told(known: Known, name: Naming): Told {
  const { live, newest } = known
  const isShown = live?.state === "shown"
  const inForm = newest ?? live
  const asked = inForm?.state === "trash" ? null : inForm
  return {
    isShown,
    heading: isShown ? seenNow(live) : "Shoppers can’t see this product",
    more: beforeNeeds(known),
    needs: (asked?.needs ?? []).map(name),
    notes: (asked?.notes ?? []).map(name),
  }
}
