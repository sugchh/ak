"use client"

import { useFormFields } from "@payloadcms/ui"
import type { FormState } from "payload"
import { useSyncExternalStore } from "react"

import { inheritedBy, PARCEL, type Inheritable } from "@/lib/product"
import type { ToldOfProduct } from "@/lib/told"
import { numberOf } from "@/utilities/number-of"

import "./product-form.css"

// What holds for an option while a field of its form is empty (CAT-71). The form's panel asks the store what its product
// has, each time that it may have changed (verdict-panel.tsx), and hands the answer on to the fields by the product's
// number: they stand in other parts of the form, and one question is enough for all seven.

type Words = ToldOfProduct["inherited"]

let known: ReadonlyMap<number, Words> = new Map()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Hands on what a product has, as the store has just told it, or that it told nothing: no older answer stands then. */
export function tellInherited(product: number, words: Words | null) {
  const now = new Map(known)
  if (words) now.set(product, words)
  else now.delete(product)
  known = now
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
function lineUnder(path: Inheritable, fields: FormState, words: Words): string | null {
  const own = ownIn(fields)
  if (inheritedBy(own).has(path))
    return words[path] === null ? "The product has none either." : `The product’s: ${words[path]}`
  // The two go together, so one alone takes neither from the product (CAT-70).
  if (path === "included" && !own.included?.length)
    return "This option has its own “Not included”, so it needs its own “What’s included” too."
  if (path === "notIncluded" && own.notIncluded.length === 0)
    return "Nothing, since this option says itself what’s included."
  return null
}

/** Under a field of an option: what its product has there, while the option takes it from that. */
export function Inherited({ path }: Readonly<{ path: Inheritable }>) {
  const product = useFormFields(([fields]) => numberOf(fields["product"]?.value))
  const words = useSyncExternalStore(
    subscribe,
    () => (product === undefined ? undefined : known.get(product)),
    () => undefined
  )
  const line = useFormFields(([fields]) => words && lineUnder(path, fields, words))
  return (
    line && (
      <div className="hint">
        <p>{line}</p>
      </div>
    )
  )
}
