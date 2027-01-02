import type { Inheritable } from "@/lib/product"
import type { Place, Reason, Verdict } from "@/lib/verdict"

// What the admin panel says of a product: whether shoppers see it now, and what it still needs (CAT-10). The rules are
// lib/verdict.ts, and here are their words, for the message after a save, the form's panel and the lists alike.

/** A reason with the names that the admin panel gives its field (CAT-12). */
export type Named = Readonly<{
  /** What the field is of, such as "Option Small", when that isn't the product itself. */
  of: string | null
  /** The row of a list that holds the field, when it is in one of an option's: "Measurement 1". */
  row?: string
  label: string
  /** The tab or the group that holds the field, or the form that does. */
  where: string
  at: Place
  says: string
}>
type Naming = (reason: Reason) => Named

/**
 * What is known of a product: the verdict on what was published, and on a newer draft where there is one. One that
 * isn't published is a draft, or lies in the trash.
 */
export type Known =
  | Readonly<{ kind: "published"; published: Verdict }>
  | Readonly<{ kind: "redrafted"; published: Verdict; draft: Verdict }>
  | Readonly<{ kind: "unpublished"; newest: Verdict }>

/** What the form's panel shows. */
export type Told = Readonly<{
  isShown: boolean
  heading: string
  more: string | null
  needs: readonly Named[]
  notes: readonly Named[]
}>

/** The same, with what the product has for an option that takes it from there, which that one's form shows (CAT-71). */
export type ToldOfProduct = Told &
  Readonly<{ inherited: Readonly<Record<Inheritable, string | null>> }>

/** What a reason is about, before the label of its field: "Option Small, Measurement 1", or nothing. */
export const aboutOf = ({ of, row }: Pick<Named, "of" | "row">) =>
  [of, row].filter(Boolean).join(", ")

/** A reason in one line: Option Small, “Price, ₹”: missing. */
function inOneLine(reason: Named) {
  const about = aboutOf(reason)
  return `${about && `${about}, `}“${reason.label}”: ${reason.says}`
}

/** A message names so many reasons, and the form lists them all. */
const MOST = 3

function allInOneLine(reasons: readonly Reason[], name: Naming): string {
  const lines = reasons.slice(0, MOST).map((reason) => inOneLine(name(reason)))
  const others = reasons.length - lines.length
  return [...lines, ...(others > 0 ? [`and ${others} more`] : [])].join("; ")
}

/** What keeps something from shoppers once it is published, after the sentences before it, or nothing. */
const stillNeeds = (before: string, reasons: readonly Reason[], name: Naming) =>
  reasons.length > 0 ? `${before}: ${allInOneLine(reasons, name)}` : ""
const BEFORE_SALE = ". Before it can go on sale, it needs"
const STILL = ". It still needs"

/** What the admin panel says after a save. */
export function afterSave(known: Known, name: Naming): string {
  switch (known.kind) {
    case "published": {
      const { state, isSold, needs } = known.published
      if (state !== "shown")
        return `Saved, but shoppers can’t see this product: ${allInOneLine(needs, name)}`
      return isSold
        ? "Saved. Shoppers can see this product, and it has sold out"
        : "Saved. This product is on sale"
    }
    case "redrafted": {
      const { needs } = known.draft
      if (known.published.state === "shown")
        return `Saved as a draft. Shoppers see the product as it was published, until you publish this${stillNeeds(STILL, needs, name)}`
      return needs.length > 0
        ? `Saved as a draft. Shoppers can’t see this product${stillNeeds(BEFORE_SALE, needs, name)}`
        : "Saved as a draft. Shoppers can’t see this product until you publish it"
    }
    case "unpublished":
      return known.newest.state === "trash"
        ? "Saved, but shoppers can’t see this product: it’s in the trash"
        : `Saved, but shoppers can’t see this product: it’s a draft${stillNeeds(BEFORE_SALE, known.newest.needs, name)}`
  }
}

/** What it says after an option is saved as a draft, with what Publish would refuse in it. */
export const afterDraftOfOption = (refused: readonly Reason[], name: Naming) =>
  `Saved as a draft. Shoppers don’t see this option until you publish it${stillNeeds(STILL, refused, name)}`

/** What a list of products says of one: of the verdict on what was published, if it is. */
export function inList(published: Verdict | undefined): string {
  if (!published) return "Not published"
  const { length } = published.needs
  if (published.state !== "shown")
    return `Hidden, for ${length === 1 ? "one reason" : `${length} reasons`}`
  return published.isSold ? "Sold out" : "On sale"
}

const seenNow = ({ isSold }: Verdict) =>
  isSold ? "Shoppers can see this product. It has sold out" : "This product is on sale"

/** What stands before the list of what is needed, or in its place. */
function beforeNeeds(known: Known): string | null {
  switch (known.kind) {
    case "published":
      return known.published.state === "shown" ? null : "It is published, and it still needs:"
    case "redrafted": {
      const form = "This form holds a newer draft"
      const isWhole = known.draft.needs.length === 0
      if (known.published.state === "shown")
        return isWhole
          ? `${form}. Shoppers see it once you publish it.`
          : `${form}. Published as it is, it would be refused or take the product off sale, since it needs:`
      return isWhole
        ? `${form}, and it has all that it needs. Publish it, and it is on sale.`
        : `${form}. Before it can go on sale, it needs:`
    }
    case "unpublished":
      if (known.newest.state === "trash") return "It’s in the trash."
      return known.newest.needs.length === 0
        ? "It’s a draft, and it has all that it needs. Publish it, and it is on sale."
        : "It’s a draft. Before it can go on sale, it needs:"
  }
}

/** What the form holds: the newest version of the product. */
const inFormOf = (known: Known): Verdict =>
  known.kind === "published"
    ? known.published
    : known.kind === "redrafted"
      ? known.draft
      : known.newest

/**
 * What the form's panel says: what shoppers see now, by what was published, and what is still needed, by what the form
 * holds. Those are two things while a published product has a newer draft.
 */
export function told(known: Known, name: Naming): Told {
  const published = known.kind === "unpublished" ? null : known.published
  const isShown = published?.state === "shown"
  const { state, needs, notes } = inFormOf(known)
  const isAsked = state !== "trash"
  return {
    isShown,
    heading: isShown ? seenNow(published) : "Shoppers can’t see this product",
    more: beforeNeeds(known),
    needs: isAsked ? needs.map(name) : [],
    notes: isAsked ? notes.map(name) : [],
  }
}

/**
 * What the form of an option lists: its own reasons, which need neither its name there nor the way to it, and how many
 * others the product needs, which the product's form lists.
 */
export function toldOfOption(all: Pick<Told, "needs" | "notes">, id: number) {
  const own = (reasons: readonly Named[]): Named[] =>
    reasons
      .filter(({ at }) => at.list === "variants" && at.id === id)
      .map(({ row = null, ...reason }) => ({ ...reason, of: row, where: "" }))
  const needs = own(all.needs)
  return { needs, notes: own(all.notes), others: all.needs.length - needs.length }
}
