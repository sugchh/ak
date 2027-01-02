"use client"

import { useFormFields } from "@payloadcms/ui"
import type { FormState } from "payload"
import { useSyncExternalStore } from "react"

import { leftByOption, PARCEL, type Left } from "@/lib/product"
import type { ToldOfProduct } from "@/lib/told"
import { numberOf } from "@/utilities/number-of"

import "./product-form.css"

// What holds for an option while a field of its form is empty (CAT-71). The form's panel asks the store what its product
// has, each time that it may have changed (verdict-panel.tsx), and hands the answer on to the fields by the product's
// number: they stand in other parts of the form, and one question is enough for all seven.

type LeftWords = ToldOfProduct["left"]

let known: ReadonlyMap<number, LeftWords> = new Map()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Hands on what a product has, as the store has just told it. */
export function tellLeft(product: number, left: LeftWords) {
  known = new Map(known).set(product, left)
  for (const listener of listeners) listener()
}

const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value)

/** What the form holds now, saved or not. Payload's form keeps the rows of a list apart from its value. */
function ownIn(fields: FormState) {
  const notIncluded = fields["notIncluded"]?.value
  return {
    sizes: fields["sizes"]?.rows,
    included: fields["included"]?.rows,
    notIncluded: isList(notIncluded) ? notIncluded : [],
    parcel: Object.fromEntries(PARCEL.map((name) => [name, fields[`parcel.${name}`]?.value])),
  }
}

/** What stands under an empty field of an option, or nothing under one that is filled in. */
function lineUnder(path: Left, fields: FormState, left: LeftWords): string | null {
  const own = ownIn(fields)
  if (leftByOption(own).has(path))
    return left[path] === null ? "The product has none either." : `The product’s: ${left[path]}`
  // The two go together, so one alone leaves neither to the product (CAT-70).
  if (path === "included" && !own.included?.length)
    return "This option has its own “Not included”, so it needs its own “What’s included” too."
  if (path === "notIncluded" && own.notIncluded.length === 0)
    return "Nothing, since this option says itself what’s included."
  return null
}

/** Under a field of an option: what its product has there, while the option leaves it to that. */
export function LeftToProduct({ path }: Readonly<{ path: Left }>) {
  const product = useFormFields(([fields]) => numberOf(fields["product"]?.value))
  const left = useSyncExternalStore(
    subscribe,
    () => (product === undefined ? undefined : known.get(product)),
    () => undefined
  )
  const line = useFormFields(([fields]) => left && lineUnder(path, fields, left))
  return (
    line && (
      <div className="hint">
        <p>{line}</p>
      </div>
    )
  )
}
